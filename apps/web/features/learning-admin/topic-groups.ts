export type Medium = 'en'|'si'|'ta';
export const topicMedia:Medium[] = ['en','si','ta'];
export type TopicLink = { sourceId:number; targetId:number; medium:Medium };
type TopicEntry = { id:number; medium:Medium; kind:string; title:string; legacyNumber?:number };

export function groupTopics<T extends TopicEntry>(entries:T[], links:TopicLink[]) {
  const byId=new Map(entries.map(entry=>[entry.id,entry]));
  const parent=new Map(links.filter(link=>byId.has(link.sourceId) && byId.has(link.targetId)).map(link=>[link.targetId,link.sourceId]));
  const groups=new Map<number,{root:T;versions:T[]}>();
  for (const entry of entries) {
    const root=byId.get(parent.get(entry.id) ?? entry.id) ?? entry;
    let group=groups.get(root.id);
    if (!group) {
      group={root,versions:[]};
      groups.set(root.id,group);
    }
    group.versions.push(entry);
  }
  return [...groups.values()].map(group=>({...group,versions:group.versions.sort((a,b)=>topicMedia.indexOf(a.medium)-topicMedia.indexOf(b.medium))}));
}
