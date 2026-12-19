'use client';

import { useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import { LocalText, useLocale } from '../localization/locale';

export function RichLessonEditor({ content,onChange }: { content:string; onChange:(html:string)=>void }) {
  const { t } = useLocale();
  const [initialContent] = useState(content);
  const editor = useEditor({
    immediatelyRender:false,
    extensions:[StarterKit.configure({ link:false }),TableKit],
    content:initialContent,
    editorProps:{ attributes:{ 'aria-label':t('Lesson content'), role:'textbox', 'aria-multiline':'true' } },
    onUpdate:({ editor }) => onChange(editor.isEmpty ? '' : editor.getHTML()),
  });
  const state = useEditorState({
    editor,
    selector:({ editor }) => ({
      bold:editor?.isActive('bold') ?? false, italic:editor?.isActive('italic') ?? false,
      underline:editor?.isActive('underline') ?? false, strike:editor?.isActive('strike') ?? false,
      bullets:editor?.isActive('bulletList') ?? false, numbered:editor?.isActive('orderedList') ?? false,
      blockquote:editor?.isActive('blockquote') ?? false, code:editor?.isActive('codeBlock') ?? false,
      table:editor?.isActive('table') ?? false,
      heading:editor?.isActive('heading',{ level:2 }) ? '2' : editor?.isActive('heading',{ level:3 }) ? '3' : 'p',
    }),
  });
  if (!editor || !state) return <p><LocalText text="Loading editor…" /></p>;
  const tools = [
    { label:'Bold', pressed:state.bold, run:() => editor.chain().focus().toggleBold().run() },
    { label:'Italic', pressed:state.italic, run:() => editor.chain().focus().toggleItalic().run() },
    { label:'Underline', pressed:state.underline, run:() => editor.chain().focus().toggleUnderline().run() },
    { label:'Strikethrough', pressed:state.strike, run:() => editor.chain().focus().toggleStrike().run() },
    { label:'Bulleted list', pressed:state.bullets, run:() => editor.chain().focus().toggleBulletList().run() },
    { label:'Numbered list', pressed:state.numbered, run:() => editor.chain().focus().toggleOrderedList().run() },
    { label:'Quote', pressed:state.blockquote, run:() => editor.chain().focus().toggleBlockquote().run() },
    { label:'Code block', pressed:state.code, run:() => editor.chain().focus().toggleCodeBlock().run() },
    { label:'Insert table', run:() => editor.chain().focus().insertTable({ rows:3,cols:3,withHeaderRow:true }).run() },
    { label:'Undo', run:() => editor.chain().focus().undo().run() },
    { label:'Redo', run:() => editor.chain().focus().redo().run() },
  ];
  return <div className="author-editor">
    <div className="author-toolbar" role="group" aria-label={t('Text formatting')}>
      <select aria-label={t('Paragraph style')} value={state.heading} onChange={(event) => {
        const value = event.target.value;
        if (value === 'p') editor.chain().focus().setParagraph().run();
        else editor.chain().focus().setHeading({ level:value === '2' ? 2 : 3 }).run();
      }}>
        <option value="p">{t('Paragraph')}</option><option value="2">{t('Heading')}</option><option value="3">{t('Subheading')}</option>
      </select>
      {tools.map(({label,pressed,run}) => <button type="button" key={label} aria-pressed={pressed} onMouseDown={(event) => event.preventDefault()} onClick={run}><LocalText text={label} /></button>)}
      {state.table && <>
        <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()}><LocalText text="Add table row" /></button>
        <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()}><LocalText text="Add table column" /></button>
        <button type="button" onClick={() => editor.chain().focus().deleteTable().run()}><LocalText text="Delete table" /></button>
      </>}
    </div>
    <EditorContent editor={editor} className="learning-authored-body" />
  </div>;
}
