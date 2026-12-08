import { useState } from 'react';
import { useHydrated } from '@tanstack/react-router';
import { Heart, Star, BarChart3, Target } from 'lucide-react';
import { Button } from './ui/button';
import { useLibrary } from './library-provider';
import { statusLabels,types,typeLabel } from '@/lib/library-types';
import { Link } from '@tanstack/react-router';
import { CheckCircle2 } from 'lucide-react';
import { readEvents,chaptersSince,readingStreak,startOfWeek,startOfMonth,recentlyFinished,weeklyChapters,longestStreak,goalProgress,weeklyGoalOf,type WeekBar } from '@/lib/reading-stats';
export function StatisticsPage() {
 const {titles,sources,settings,updateSettings}=useLibrary();const hydrated=useHydrated();
 const [showAllStats,setShowAllStats]=useState(false);
 const [showAllTags,setShowAllTags]=useState(false);
 const [showAllSources,setShowAllSources]=useState(false);
 const visible=titles.filter(t=>settings.showMature||(!t.mature&&!sources.find(s=>s.id===t.siteId)?.adult));
 const totalChapters=visible.reduce((sum,t)=>sum+(Number.isFinite(t.progress?.chap)?t.progress?.chap??0:0),0);
 const events=readEvents(visible);const streak=readingStreak(events);const bestStreak=Math.max(longestStreak(events),streak);const goal=weeklyGoalOf(settings);const doneThisWeek=chaptersSince(events,startOfWeek());const finished=recentlyFinished(visible);
 const stats=[['In library',visible.length],[`Reading streak · best ${bestStreak}`,`${streak} ${streak===1?'day':'days'}`],['Chapters this week',chaptersSince(events,startOfWeek())],['Chapters this month',chaptersSince(events,startOfMonth())],['Chapters read',totalChapters],['Favorites',visible.filter(t=>t.favorite).length],['Average rating',visible.filter(t=>t.rating!==undefined).length?(visible.reduce((s,t)=>s+(t.rating??0),0)/visible.filter(t=>t.rating!==undefined).length).toFixed(1):'—'],...Object.entries(statusLabels).map(([v,l])=>[l,visible.filter(t=>t.status===v).length]),...types.map(type=>[typeLabel(type),visible.filter(t=>t.type===type).length]),['Mature titles',visible.filter(t=>t.mature).length]];
 const tagCounts=Object.entries(visible.flatMap(t=>t.tags).reduce<Record<string,number>>((a,t)=>({...a,[t]:(a[t]??0)+1}),{})).sort((a,b)=>b[1]-a[1]);
 const statsToShow=showAllStats?stats:stats.filter(([,value],index)=>index===0||(String(value)!=='0'&&String(value)!=='0 days'&&String(value)!=='—'));
 const sourceCounts=sources.filter(s=>settings.showMature||!s.adult).map(s=>({source:s,count:visible.filter(t=>t.siteId===s.id).length}));
 const sourcesToShow=showAllSources?sourceCounts:sourceCounts.filter(s=>s.count>0);
 const emptyStatCount=stats.filter(([,value],index)=>index>0&&(String(value)==='0'||String(value)==='0 days'||String(value)==='—')).length;
 const hasUnusedSourceStats=sourceCounts.some(s=>s.count===0);
 return <><div className="page-heading"><div><h1>Statistics</h1><p className="section-note">Your library at a glance.</p></div>{emptyStatCount>0&&<Button type="button" variant="ghost" size="sm" aria-expanded={showAllStats} onClick={()=>setShowAllStats(v=>!v)}>{showAllStats?'Hide empty statistics':'Show all statistics'}</Button>}</div>
 <div className="stat-grid">{statsToShow.map(([label,value],i)=><div className={i===0?'stat-card stat-card--hero':i<7||label==='Mature titles'?'stat-card stat-card--wide':'stat-card'} key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
 {hydrated&&<WeeklyPanel bars={weeklyChapters(events,8)} goal={goal} done={doneThisWeek} onGoal={n=>updateSettings({weeklyGoal:n})}/>}
 {visible.length>0&&events.length===0&&<p className="section-note">Weekly charts count chapters marked read in Tomeki, not imported progress totals.</p>}
 <div className="distributions">
  <section className="distribution"><h2 className="flex items-center gap-2"><CheckCircle2 size={18}/>Recently finished</h2>{finished.length?finished.map(t=><Link to="/title/$id" params={{id:t.id}} className="distribution-row no-underline" key={t.id}><span>{t.name}</span><span>{new Date(t.completedAt??0).toLocaleDateString()}</span></Link>):<p className="section-note">No completed titles.</p>}</section>
  <section className="distribution"><h2 className="flex items-center gap-2"><Star size={18}/>Popular tags</h2>{tagCounts.length?tagCounts.slice(0,showAllTags?undefined:10).map(([tag,count])=><div className="distribution-row" key={tag}><span>{tag}</span><span>{count} titles</span></div>):<p className="section-note">No tags yet.</p>}{tagCounts.length>10&&<Button type="button" variant="ghost" size="sm" aria-expanded={showAllTags} onClick={()=>setShowAllTags(v=>!v)}>{showAllTags?'Show fewer tags':`Show all ${tagCounts.length} tags`}</Button>}</section>
  <section className="distribution"><h2 className="flex items-center gap-2"><Heart size={18}/>Sources</h2>{sourcesToShow.map(({source,count})=><div className="distribution-row" key={source.id}><span>{source.name}</span><span>{count} titles</span></div>)}{!sourcesToShow.length&&<p className="section-note">No linked sources yet.</p>}{hasUnusedSourceStats?<Button type="button" variant="ghost" size="sm" aria-expanded={showAllSources} onClick={()=>setShowAllSources(v=>!v)}>{showAllSources?'Hide unused sources':'Show all sources'}</Button>:null}</section>
 </div></>;
}

function WeeklyPanel({bars,goal,done,onGoal}:{bars:WeekBar[];goal:number;done:number;onGoal:(n:number)=>void}) {
 const [editing,setEditing]=useState(false);const [draft,setDraft]=useState(goal?String(goal):'');
 const progress=goalProgress(done,goal);
 const max=Math.max(goal,...bars.map(b=>b.chapters),1);
 const label=(ts:number)=>new Date(ts).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 function save(){const n=Math.round(Number(draft));if(Number.isFinite(n)&&n>=1&&n<=1000){onGoal(n);setEditing(false);}}
 return <section className="weekly-panel" aria-label="Weekly reading">
  <div className="weekly-head"><h2 className="flex items-center gap-2"><BarChart3 size={18}/>Chapters per week</h2><span>Last 8 weeks</span></div>
  <div className="weekly-plot" role="img" aria-label={`Chapters read per week, oldest first. ${bars.map(b=>`Week of ${label(b.start)}: ${b.chapters}`).join('. ')}.${goal?` Weekly goal: ${goal}.`:''}`}>
   {goal>0&&<span className="weekly-goal-line" style={{bottom:`${goal/max*100}%`}}><span>Goal {goal}</span></span>}
   {bars.map((b,i)=>{const pct=b.chapters/max*100;return <div className={i===bars.length-1?'weekly-col is-current':'weekly-col'} key={b.start}><span className="weekly-value" style={{bottom:`calc(${pct}% + 3px)`}}>{b.chapters||''}</span><div className="weekly-fill" style={{height:`${pct}%`}}/></div>;})}
  </div>
  <div className="weekly-labels" aria-hidden="true">{bars.map(b=><span key={b.start}>{label(b.start)}</span>)}</div>
  {goal>0||editing?<div className="goal-box">
   <h3 className="flex items-center gap-2"><Target size={16}/>Weekly goal</h3>
   {progress?<><div className="goal-text"><strong>{progress.reached?'Goal reached':`${progress.left} to go`}</strong><span>{done} / {progress.goal} chapters</span></div><div className="goal-track" role="progressbar" aria-label="Weekly goal progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.pct}><div className={progress.reached?'is-done':''} style={{transform:`scaleX(${progress.pct/100})`}}/></div></>:null}
   {editing?<form className="goal-edit" onSubmit={e=>{e.preventDefault();save();}}><label className="field">Chapters per week<input type="number" inputMode="numeric" min={1} max={1000} autoFocus value={draft} onChange={e=>setDraft(e.target.value)}/></label><Button type="submit">Save goal</Button><Button type="button" variant="ghost" onClick={()=>setEditing(false)}>Cancel</Button></form>
   :<div className="goal-actions"><Button type="button" variant="secondary" onClick={()=>{setDraft(goal?String(goal):'');setEditing(true);}}>{goal?'Change goal':'Set goal'}</Button>{goal>0&&<Button type="button" variant="ghost" onClick={()=>onGoal(0)}>Remove</Button>}</div>}
  </div>:<div className="goal-actions"><Button type="button" variant="ghost" onClick={()=>{setDraft('');setEditing(true);}}>Set a weekly goal (optional)</Button></div>}
 </section>;
}
