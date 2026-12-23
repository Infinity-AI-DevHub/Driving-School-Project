import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';

export const practicalTopics = [
  'Vehicle Inspection (Exterior & Interior)',
  'Mechanism (Gears, clutch, turbo, air suspension, air brakes, retarder systems & accelerator)',
  'Engine Start and Stop',
  'Gas Filling',
  'Trailer Attachment and Detachment',
  'Trailer and Machine Leveling',
  'Loading and Unloading',
  'Drive and Brake',
  'Start and Enter the Road',
  'Drive and Parking',
  'Reverse (Straight)',
  'Reverse (LHS 90°)',
  'Roundabouts and City Driving',
  'Trial Test Route',
] as const;
const general = practicalTopics.filter((_, index) => index < 3 || index > 6);
type Revision = RowDataPacket & { revision: number; topics: string[] | string };
type ClassRow = RowDataPacket & { code: string; label: string; active: number; revision: number; topics: string[] | string | null };
export const topicSelection = z.array(z.string().trim().min(1).max(180)).min(1).max(40)
  .refine((items) => new Set(items.map((item) => item.toLowerCase())).size === items.length);
export const curriculumUpdate = z.object({ revision: z.number().int().min(0).max(4294967294), topics: topicSelection }).strict();
export const curriculumClass = z.string().trim().min(1).max(16);

const topicId = z.string().regex(/^[a-zA-Z0-9-]{1,64}$/);
const title = z.string().trim().min(1).max(180);
const groupSchema = z.object({ id:topicId, title, children:z.array(z.object({id:topicId,title}).strict()).max(100) }).strict();
const assignmentSchema = z.object({groupId:topicId,childIds:z.array(topicId).max(100)}).strict();
const catalogueSchema = z.object({
  groups:z.array(groupSchema).max(100),
  assignments:z.array(z.object({code:curriculumClass,groups:z.array(assignmentSchema).max(100)}).strict()).max(100),
}).strict();
export const catalogueUpdate = catalogueSchema.extend({revision:z.number().int().min(0).max(4294967294),sourceVersion:z.string().length(64)}).strict();
type Catalogue = z.infer<typeof catalogueSchema>;
type Group = Catalogue['groups'][number];
type Assignment = Catalogue['assignments'][number];
type Db = Pick<PoolConnection,'execute'>;
type CatalogueRow = RowDataPacket & {revision:number;catalogue:Catalogue|string|null};
const decode = <T>(value:T|string):T => typeof value==='string' ? JSON.parse(value) as T : value;
const stableId = (value:string) => createHash('sha256').update(value.toLowerCase()).digest('hex').slice(0,32);
const label = (parent:string,child:string) => `${parent} (${child})`;

function splitTopic(topic:string) {
  const match=topic.match(/^(.+?)\s*\(([^()]*)\)$/);
  return match ? {title:match[1].trim(),children:match[2].split(/,|\s+&\s+/).map(item=>item.trim()).filter(Boolean)} : {title:topic,children:[]};
}

function bootstrap(classes:{code:string;topics:string[]}[]):Catalogue {
  const groups:Group[]=[];
  function add(topic:string) {
    const parsed=splitTopic(topic);
    const id=stableId(parsed.title);
    let group=groups.find(item=>item.id===id);
    if(!group){group={id,title:parsed.title,children:[]};groups.push(group);}
    const childIds=parsed.children.map(title=>{
      const childId=stableId(id+'/'+title);
      if(!group.children.some(child=>child.id===childId)) group.children.push({id:childId,title});
      return childId;
    });
    return {groupId:id,childIds};
  }
  practicalTopics.forEach(add);
  const assignments=classes.map(item=>{
    const assigned:Assignment['groups']=[];
    for(const topic of item.topics){
      const next=add(topic);
      const existing=assigned.find(group=>group.groupId===next.groupId);
      if(existing) existing.childIds=[...new Set([...existing.childIds,...next.childIds])];
      else assigned.push(next);
    }
    return {code:item.code,groups:assigned};
  });
  return {groups,assignments};
}

function assignedGroups(catalogue:Catalogue,code:string) {
  return (catalogue.assignments.find(item=>item.code===code)?.groups??[]).flatMap(assignment=>{
    const group=catalogue.groups.find(item=>item.id===assignment.groupId);
    if(!group) return [];
    return [{id:group.id,title:group.title,children:group.children.filter(child=>assignment.childIds.includes(child.id))
      .map(child=>({...child,label:label(group.title,child.title)}))}];
  });
}

function flatten(catalogue:Catalogue,code:string) {
  return assignedGroups(catalogue,code).flatMap(group=>group.children.length?group.children.map(child=>child.label):[group.title]);
}

function validateCatalogue(catalogue:Catalogue,classes:{code:string}[]) {
  const unique=(items:string[])=>new Set(items.map(item=>item.toLowerCase())).size===items.length;
  if(!unique(catalogue.groups.map(item=>item.title)) || !unique(catalogue.groups.flatMap(group=>[group.id,...group.children.map(child=>child.id)]))) throw new BadRequestException('Main topic names and topic IDs must be unique.');
  for(const group of catalogue.groups){
    if(!unique(group.children.map(child=>child.title)) || group.children.some(child=>label(group.title,child.title).length>180)) throw new BadRequestException('Subtopic names must be unique and the combined topic label must fit 180 characters.');
  }
  if(!unique(catalogue.assignments.map(item=>item.code)) || catalogue.assignments.some(item=>!classes.some(row=>row.code===item.code))) throw new BadRequestException('Choose valid, distinct vehicle classes.');
  for(const assignment of catalogue.assignments){
    if(!unique(assignment.groups.map(item=>item.groupId))) throw new BadRequestException('A main topic can only be assigned once per class.');
    for(const item of assignment.groups){
      const group=catalogue.groups.find(group=>group.id===item.groupId);
      if(!group || !unique(item.childIds) || item.childIds.some(id=>!group.children.some(child=>child.id===id))) throw new BadRequestException('Choose existing main topics and their own subtopics.');
    }
    if(!unique(flatten(catalogue,assignment.code))) throw new BadRequestException('Assigned topic labels must be unique within each class.');
  }
}

@Injectable()
export class PracticalCurriculum {
  constructor(private readonly connections: Connections) {}

  private async legacyClasses(db:Db) {
    const [rows] = await db.execute<ClassRow[]>(
      `SELECT p.code,p.label,p.active,COALESCE(c.revision,0) AS revision,c.topics
       FROM pricing_vehicle_classes p LEFT JOIN practical_curricula c ON c.class_code=p.code
       AND c.revision=(SELECT MAX(revision) FROM practical_curricula WHERE class_code=p.code)
       ORDER BY p.active DESC,p.code`);
    return rows.map(row=>({ ...row,revision:Number(row.revision),topics:row.topics===null ? [...this.defaults(row.code)] : decode<string[]>(row.topics) }));
  }

  private async current(db:Db,lock=false) {
    const [[row]]=await db.execute<CatalogueRow[]>(`SELECT revision,catalogue FROM practical_topic_catalogues ORDER BY revision DESC LIMIT 1 ${lock?'LOCK IN SHARE MODE':''}`);
    return {revision:Number(row.revision),catalogue:row.catalogue===null?null:decode<Catalogue>(row.catalogue)};
  }

  async catalogue(db:Db=this.connections.mysql) {
    const classes=await this.legacyClasses(db);
    const current=await this.current(db);
    const catalogue=current.catalogue??bootstrap(classes);
    const sourceVersion=createHash('sha256').update(JSON.stringify(classes.map(({code,revision})=>[code,revision]))).digest('hex');
    return {...catalogue,revision:current.revision,sourceVersion,classes:classes.map(({code,label,active})=>({code,label,active}))};
  }

  async list() {
    const catalogue=await this.catalogue();
    return catalogue.classes.map(row=>({...row,revision:catalogue.revision,topics:flatten(catalogue,row.code),groups:assignedGroups(catalogue,row.code)}));
  }

  async topicsForCompletion(db: PoolConnection, code: string) {
    await db.execute('SELECT revision FROM practical_topic_catalogues WHERE revision=0 LOCK IN SHARE MODE');
    await db.execute('SELECT code FROM pricing_vehicle_classes WHERE code=? LOCK IN SHARE MODE', [code]);
    const current=await this.current(db,true);
    if(current.catalogue)return flatten(current.catalogue,code);
    const saved=await this.latest(db,code,true);
    return flatten(bootstrap([{code,topics:saved?decode<string[]>(saved.topics):[...this.defaults(code)]}]),code);
  }

  async saveCatalogue(actor:string,input:z.infer<typeof catalogueUpdate>) {
    const db=await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await db.execute('SELECT revision FROM practical_topic_catalogues WHERE revision=0 FOR UPDATE');
      const current=await this.catalogue(db);
      if(current.revision!==input.revision || current.sourceVersion!==input.sourceVersion) throw new ConflictException('The curriculum changed. Reload before saving.');
      const {groups,assignments}=input;
      const catalogue={groups,assignments};
      validateCatalogue(catalogue,current.classes);
      await db.execute('INSERT INTO practical_topic_catalogues(revision,catalogue,updated_by,updated_at) VALUES (?,?,?,UTC_TIMESTAMP())',[current.revision+1,JSON.stringify(catalogue),actor]);
      await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at) VALUES (?,'training.curriculum_saved','catalogue',UTC_TIMESTAMP())",[actor]);
      await db.commit();
    } catch(error){await db.rollback();throw error;}
    finally{db.release();}
  }

  async save(code: string, actor: string, input: z.infer<typeof curriculumUpdate>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await db.execute('SELECT revision FROM practical_topic_catalogues WHERE revision=0 FOR UPDATE');
      if((await this.current(db)).revision!==0) throw new ConflictException('Use the main topic catalogue to edit curricula.');
      const [[vehicleClass]] = await db.execute<RowDataPacket[]>('SELECT code FROM pricing_vehicle_classes WHERE code=? FOR UPDATE', [code]);
      if (!vehicleClass) throw new NotFoundException('Vehicle class not found.');
      const current = await this.latest(db, vehicleClass.code);
      if ((current?.revision ?? 0) !== input.revision) {
        throw new ConflictException('The curriculum changed. Reopen this vehicle class before saving.');
      }
      await db.execute('INSERT INTO practical_curricula (class_code,revision,topics,updated_by,updated_at) VALUES (?,?,?,?,UTC_TIMESTAMP())',
        [vehicleClass.code,input.revision+1,JSON.stringify(input.topics),actor]);
      await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,'training.curriculum_saved',?,UTC_TIMESTAMP())",
        [actor,vehicleClass.code]);
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    } finally { db.release(); }
  }

  private async latest(db: PoolConnection, code: string, lock=false) {
    const [[row]] = await db.execute<Revision[]>(
      `SELECT revision,topics FROM practical_curricula WHERE class_code=? ORDER BY revision DESC LIMIT 1 ${lock?'LOCK IN SHARE MODE':''}`, [code]);
    return row;
  }

  private defaults(code: string) {
    return code === 'CE' ? practicalTopics : general;
  }
}
