import { createFileRoute } from '@tanstack/react-router';
import { useLibrary } from '@/components/library-provider';
import { TitleDetail } from '@/components/title-detail';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/title/$id')({head:()=>pageHead('Title details','View title metadata, chapter links, ratings, notes, and your local reading history.'),component:Detail});
function Detail(){const {id}=Route.useParams();const {titles,loading,settings,sources}=useLibrary();const title=titles.find(t=>t.id===id);if(loading)return <p className="section-note">Opening title…</p>;if(!title)return <h1>Title not found</h1>;if(!settings.showMature&&(title.mature||sources.find(s=>s.id===title.siteId)?.adult))return <p className="section-note">This title is hidden by your mature-content preference.</p>;return <TitleDetail key={title.id} title={title}/>;}