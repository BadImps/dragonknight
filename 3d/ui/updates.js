'use strict';
window.UpdatePage=(()=>{
  const repo='BadImps/dragonknight';
  const website='https://github.com/'+repo+'/releases/latest';
  const cache='dk3_public_release_notes_v1';
  function stable(rows){
      return rows.filter(r=>r&&!r.draft&&!r.prerelease&&/^v?\d+\.\d+\.\d+$/.test(r.tag_name))
        .sort((a,b)=>String(b.published_at).localeCompare(String(a.published_at)))
        .map(({tag_name,published_at,body})=>({tag_name,published_at,body}));
    }

  const bridge=window.DragonknightNative;
  let pending,lastChecked=0;
  function newer(tag,installed){
    if(!/^v?\d+\.\d+\.\d+$/.test(installed))return false;
    const remote=tag.replace(/^v/,'').split('.').map(Number);
    const local=installed.replace(/^v/,'').split('.').map(Number);
    return remote.some((value,i)=>value>local[i]&&remote.slice(0,i).every((v,j)=>v===local[j]));
  }
  function notify(ready){
    document.documentElement.classList.toggle('dk-update-ready',ready);
    document.getElementById('btn-options')?.setAttribute('aria-label',ready?'Settings, update available':'Settings');
  }
  async function readReleases(){
    const request=new AbortController();
    const timeout=setTimeout(()=>request.abort(),12000);
    try{
      const response=await fetch(bridge?.installedVersion?'release-history.json':
        'https://api.github.com/repos/'+repo+'/releases?per_page=30',
        {signal:request.signal,cache:'no-store',credentials:'omit'});
      if(!response.ok)throw Error('GitHub unavailable');
      const data=await response.json(),rows=stable(data);
      if(!rows.length)throw Error('No releases');
      const tag=rows[0].tag_name;
      const release=data.find(r=>r.tag_name===tag&&!r.draft&&!r.prerelease);
      const installed=bridge?.installedVersion?.()?.split('|')[0];
      const available=newer(tag,installed);
      // Match the APK names and digest required by Android Updater.github.
      const ready=!!(available&&bridge?.checkForUpdates&&release.assets?.some(asset=>
        (asset.name==='Dragonknight-'+tag+'.apk'||asset.name==='dragonknight-android-release.apk')&&
        /^sha256:[a-f0-9]{64}$/i.test(asset.digest)&&asset.browser_download_url));
      notify(ready);
      try{localStorage.setItem(cache,JSON.stringify(rows))}catch{}
      const message=ready?'Update available · '+tag:!installed?'Latest release · '+tag:
        available?'Android download unavailable · '+tag:'Your game is up to date.';
      return {rows,ready,message};
    }catch(error){
      notify(false);
      throw error;
    }finally{clearTimeout(timeout)}
  }
  function lookup(){
    if(!pending)pending=readReleases().finally(()=>{pending=null;lastChecked=Date.now()});
    return pending;
  }
  if(bridge?.installedVersion&&bridge?.checkForUpdates){
    const poll=()=>{if(!document.hidden)lookup().catch(()=>{})};
    window.addEventListener('load',poll);
    window.addEventListener('online',poll);
    document.addEventListener('visibilitychange',()=>{if(Date.now()-lastChecked>300000)poll()});
  }
  function open(check){
    if(document.getElementById('dk-updates'))return;

    const dialog=document.createElement('dialog');
    dialog.id='dk-updates';
    dialog.setAttribute('aria-labelledby','dk-update-heading');
    dialog.innerHTML=`
      <header><h2 id="dk-update-heading">Game updates</h2><button aria-label="Close updates">✕</button></header>
      <div class="update-columns">
        <section aria-label="Release history">
          <div class="update-nav"><button aria-label="Previous release">‹</button>
            <strong aria-live="polite">Update notes</strong><button aria-label="Newer release">›</button></div>
          <small class="update-date"></small>
          <article tabindex="0" aria-label="Update notes"></article>
        </section>
        <aside>
          <h3>Current version</h3><strong class="update-version"></strong><small class="update-build"></small>
          <p role="status"></p>
          <button class="update-check" disabled>Update Now</button>
          <button class="update-site">Go to website ↗</button>
          <small>Download the APK manually from GitHub.</small>
        </aside>
      </div>`;
    const find=q=>dialog.querySelector(q);
    const notes=find('article'),status=find('[role=status]'),checkBtn=find('.update-check');
    const [older,newer]=dialog.querySelectorAll('.update-nav button');
    const [version,build]=(bridge?.installedVersion?.()||'').split('|');
    find('.update-version').textContent=version?'v'+version:bridge?'Unavailable':'Browser preview';
    find('.update-build').textContent=build?'Build '+build:'';
    let releases=[],index=0;
    function show(i){
      index=i;
      const entry=releases[index];
      older.disabled=i+1>=releases.length;
      newer.disabled=i===0;
      find('.update-nav strong').textContent=entry?.tag_name||'Update notes';
      find('.update-date').textContent=entry?[(i===0?'Latest':'Earlier release'),entry.published_at?.slice(0,10)].filter(Boolean).join(' · '):'';
      // Treat remote Markdown as plain text, including any embedded HTML.
      notes.textContent=entry?(entry.body?.trim()||'No release notes provided.')
        .replace(/^#{1,6} +/gm,'').replace(/^[-*] /gm,'• ').replace(/\*\*/g,'')
        .replace(/https:\/\/github\.com\/BadImps\/dragonknight\/compare\/([^\s]+)/gi,'$1'):'Loading release notes…';
      notes.scrollTop=0;
    }
    function step(delta){
      if(releases[index+delta])show(index+delta);
    }
    older.onclick=()=>step(1);
    newer.onclick=()=>step(-1);
    dialog.onkeydown=e=>{
      if(e.key==='ArrowLeft')step(1);
      if(e.key==='ArrowRight')step(-1);
    };
    let start;
    const pane=find('section');
    pane.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
    pane.ontouchend=e=>{
      if(!start)return;
      const end=e.changedTouches[0],dx=end.clientX-start.clientX;
      if(Math.abs(dx)>42&&Math.abs(dx)>1.5*Math.abs(end.clientY-start.clientY))step(dx>0?1:-1);
      start=null;
    };
    find('header button').onclick=()=>dialog.close();
    find('.update-site').onclick=()=>{
      if(bridge?.openReleaseWebsite)bridge.openReleaseWebsite();
      else window.open(website,'_blank','noopener,noreferrer');
    };
    async function refresh(){
      checkBtn.disabled=true;
      status.textContent='Checking GitHub…';
      try{
        const result=await lookup();
        if(!dialog.open)return;
        const selected=index?releases[index]?.tag_name:null;
        releases=result.rows;
        show(Math.max(0,releases.findIndex(r=>r.tag_name===selected)));
        checkBtn.disabled=!(check&&result.ready);
        status.textContent=result.message;
      }catch{
        if(!releases.length)notes.textContent='Notes unavailable. Check your connection and try again.';
        status.textContent='Could not check for updates. Reconnect and reopen this page.';
      }
    }
    checkBtn.onclick=()=>{if(!checkBtn.disabled)check()};
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
    try{releases=stable(JSON.parse(localStorage.getItem(cache)||'[]'))}catch{}
    show(0);
    refresh();
  }
  return {open};
})();
