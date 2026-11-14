import { createFileRoute } from '@tanstack/react-router';
import { useLibrary } from '@/components/library-provider';
import { TitleForm } from '@/components/title-form';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/title/$id_/edit')({head:()=>pageHead('Edit title','Update title metadata, cover images, tags, chapter links, and reading progress without losing other information.'),component:Edit});
function Edit(){const {id}=Route.useParams();const {titles,sources,settings,loading}=useLibrary();const title=titles.find(t=>t.id===id);if(loading)return <p className="section-note">Opening title…</p>;if(!title)return <h1>Title not found</h1>;if(!settings.showMature&&(title.mature||sources.find(s=>s.id===title.siteId)?.adult))return <p className="section-note">This title is hidden by your mature-content preference.</p>;return <TitleForm key={title.id} existing={title}/>;}