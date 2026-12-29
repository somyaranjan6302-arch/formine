const app=document.querySelector('#app'), tools=document.querySelector('#tools');
const preview=location.pathname==='/preview', api='/api'+location.pathname;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let status, step=0, heartTimer, messageTimer, audio, version=0, quizQuestion=0, quizWrong=0;
async function request(path,data){
  const res=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result=await res.json(); if(!res.ok)throw Error(result.error); return result;
}
const button=(text,id='next',soft=false)=>'<button type="button" class="'+(soft?'soft':'primary')+'" id="'+id+'">'+text+'</button>';
const on=(id,fn)=>{const el=document.getElementById(id);if(el)el.onclick=fn;};
function render(html,kicker='',className=''){
  clearInterval(heartTimer);clearTimeout(messageTimer);document.body.classList.remove('blackout');
  document.body.classList.toggle('finale-open',className==='finale');
  app.innerHTML='<section tabindex="-1" class="scene '+className+'">'+(kicker?'<div class="kicker">'+kicker+'</div>':'')+html+'</section>';
  app.firstElementChild.focus({preventScroll:true});window.scrollTo(0,0);
}
function header(){
  tools.innerHTML='';
}
const envelope=(label,id)=>'<button class="envelope" id="'+id+'" aria-label="'+label+'"><span class="flap"></span><span class="seal">♥</span><span class="address">'+label+'</span></button>';
const title=(first,last)=>'<h1>'+first+'<em>'+last+'</em></h1>';
function draw(){
  header();
  const next=()=>{step++;draw();};
  const response=html=>{document.querySelector('#response').innerHTML=html;on('next',next);};
  if(step===0){
    render(title('A little something','for you.')+envelope('For '+esc(status.nickname)+' only 💌','open')+'<p id="hint">Tap the seal to open</p><div id="response"></div>');
    on('open',()=>{const el=document.querySelector('#open');el.classList.add('opened');el.disabled=true;document.querySelector('#hint').hidden=true;response('<p>Enter the passcode date to open your surprise.</p><form id="unlock-form"><label>Unlock date<input name="passcode" type="date" required></label><button class="primary">Unlock the envelope</button><p id="pass-error" role="status"></p></form>');document.querySelector('[name="passcode"]').focus();document.querySelector('#unlock-form').onsubmit=async e=>{e.preventDefault();const submit=e.target.querySelector('button');submit.disabled=true;try{await request(api+'/passcode',{passcode:e.target.elements.passcode.value});step=1;draw();}catch(err){document.querySelector('#pass-error').textContent=err.message;submit.disabled=false;}};});
  }else if(step===1){
    const messages=['Your smile makes my whole day.','I love how silly we can be together.','Every little moment feels better with you.'];
    render(title('Catch my','heart.')+'<div class="playfield">'+messages.map((_,i)=>'<button class="heart" aria-label="Catch heart '+(i+1)+'">♥</button>').join('')+'</div><p class="heart-message" aria-live="polite" aria-atomic="true"></p><div id="response"></div>');
    let count=0,showingMessage=false;const hearts=[...app.querySelectorAll('.heart')];
    const field=app.querySelector('.playfield');
    const move=()=>hearts.forEach(el=>{if(el.disabled||showingMessage)return;el.style.left=Math.round(Math.random()*Math.max(0,field.clientWidth-el.offsetWidth))+'px';el.style.top=Math.round(Math.random()*Math.max(0,field.clientHeight-el.offsetHeight))+'px';});
    move();heartTimer=setInterval(move,850);
    hearts.forEach((el,i)=>el.onclick=()=>{
      if(showingMessage)return;
      showingMessage=true;count++;
      field.classList.add('is-paused');
      el.disabled=true;
      el.textContent='♥';
      const message=app.querySelector('.heart-message');
      message.classList.remove('is-fading');
      message.textContent=messages[i];
      messageTimer=setTimeout(()=>{
        message.classList.add('is-fading');
        messageTimer=setTimeout(()=>{
          message.textContent='';
          if(count===3){
            clearInterval(heartTimer);response(button('Continue'));document.querySelector('#next').focus();
          }else{
            showingMessage=false;
            field.classList.remove('is-paused');
          }
        },650);
      },2500);
    });
  }else if(step===2){
    render(title('Let’s play','a game!')+'<p>I know you love to ask questions, but this time you have to answer hehe.</p>'+button('Start the quiz','begin'));
    on('begin',()=>{quizQuestion=0;quizWrong=0;step=3;draw();});
  }else if(step===3){
    const questions=[
      {text:'When did we start talking?',options:['7 Nov','8 Nov','11 Nov','10 Nov'],answer:1,correct:'You remember everything 💗, Love u Honeyyyyyyyyyyyyyyyyyyyyyyyyyyyy'},
      {text:'When did we confess our feelings?',options:['21 Nov','22 Nov','23 Nov','24 Nov'],answer:1,correct:'That day became one of my favourites 💗'},
      {text:'What do I love the most?',options:['Cricket','You','Games','Movies'],answer:1,correct:'Always you. No contest 💗'}
    ];
    const funny=['Nope! My heart says try another one 😄','Not that one—one less choice for you!','Last option standing. You’ve got this!'];
    const q=questions[quizQuestion];
    render(title('A very serious','quiz.')+'<p class="question-number">Question '+(quizQuestion+1)+' of 3</p><p class="question">'+q.text+'</p><div class="choices">'+q.options.map((text,i)=>'<button class="choice" data-answer="'+i+'">'+text+'</button>').join('')+'</div><p id="quiz-feedback" role="status"></p><div id="response"></div>');
    app.querySelectorAll('.choice').forEach(el=>el.onclick=()=>{const choice=Number(el.dataset.answer);el.disabled=true;if(choice===q.answer){app.querySelectorAll('.choice').forEach(option=>option.disabled=true);app.querySelector('#quiz-feedback').textContent=q.correct;const last=quizQuestion===questions.length-1;document.querySelector('#response').innerHTML=button(last?'Continue to the surprise':'Next question');on('next',()=>{if(last){step=4;}else quizQuestion++;quizWrong=0;draw();});}else{app.querySelector('#quiz-feedback').textContent=funny[Math.min(quizWrong,funny.length-1)];quizWrong++;}});
  }else if(step===4){
    const messages=['I’d pick you in every universe.','You are the person I waited so long for. You don’t know how lucky I am to have my Jaan.','I want you to achieve all your dreams, and I’ll always be cheering you on.'];
    render(title('Pop the','balloons.')+'<p>There are three little things I want to tell you.</p><div class="play">'+messages.map((_,i)=>'<button class="balloon" aria-label="Pop balloon '+(i+1)+'"></button>').join('')+'</div><p class="heart-message" role="status" aria-atomic="true"></p><div id="response"></div>');
    let count=0,showingMessage=false;
    const balloons=[...app.querySelectorAll('.balloon')],message=app.querySelector('.heart-message');
    balloons.forEach((el,i)=>{
      if(i>0){el.disabled=true;el.classList.add('is-locked');}
      el.onclick=()=>{
        if(showingMessage||i!==count)return;
        showingMessage=true;el.disabled=true;el.textContent='✦';
        message.classList.remove('is-fading');message.textContent=messages[i];
        messageTimer=setTimeout(()=>{
          message.classList.add('is-fading');
          messageTimer=setTimeout(()=>{
            message.textContent='';count++;
            if(count===balloons.length){response(button('Make a wish'));document.querySelector('#next').focus();}
            else{showingMessage=false;balloons[count].classList.remove('is-locked');balloons[count].disabled=false;}
          },650);
        },7000);
      };
    });
  }else if(step===5){
    render(title('Make a','wish.')+'<p>Close your eyes for a second, then tap the candle.</p><div class="cake"><button id="wish" class="candle" aria-label="Blow out the candle"><span class="flame"></span><span class="wick"></span></button><div class="icing"></div><div class="cake-base"></div><div class="plate"></div></div>');
    on('wish',()=>{const current=version;document.querySelector('#wish').disabled=true;document.body.classList.add('blackout');setTimeout(()=>{if(current===version){step=6;draw();}},matchMedia('(prefers-reduced-motion: reduce)').matches?150:1050);});
  }else reveal();
}
function reveal(){
  render('<div class="emblem">♡</div>'+title('I made this for your birthday,',esc(status.nickname)+' 💖')+button('Preparing your surprise…','final')+'<p id="final-status" role="status"></p>','THE LITTLE SECRET');
  const control=document.querySelector('#final');
  control.disabled=true;
  let readyGift;
  request(api+'/finale').then(gift=>{
    readyGift=gift;
    control.textContent='See your birthday surprise';
    control.disabled=false;
  }).catch(err=>{
    document.querySelector('#final-status').textContent=err.message;
    control.textContent='Retry loading surprise';
    control.disabled=false;
  });
  on('final',()=>{
    if(readyGift)finale(readyGift);
    else openFinale();
  });
}
async function openFinale(){
  const current=++version;
  try{const gift=await request(api+'/finale');if(current===version)finale(gift);}
  catch(err){if(current!==version)return;render(title('Still','sealed.')+'<p>'+esc(err.message)+'</p>'+button('Try again','final'));on('final',openFinale);}
}
function finale(gift){
  const photos=[gift.cover,...gift.gallery];
  const firstPage=Math.min(1,Math.max(0,Math.ceil(photos.length/6)-1));
  header();
  render('<div id="polaroids" class="scrapbook"></div>','', 'finale');
  const panel=document.querySelector('#polaroids');
  const musicControl='<div class="scrapbook-music"><button type="button" class="soft" id="music" hidden>Tap to play music</button></div>';
  audio=new Audio(gift.music);audio.loop=true;audio.preload='auto';
  function bindMusic(){
    if(!audio)return;
    const play=document.querySelector('#music');
    if(!play)return;
    const playMusic=async()=>{
      try{await audio.play();play.hidden=true;}
      catch{play.textContent='Tap to play music';play.hidden=false;}
    };
    on('music',playMusic);
  }
  function boardMarkup(){
    return '<div class="scrapbook-hearts" aria-hidden="true">'+Array.from({length:8},()=>'<i>♥</i>').join('')+'</div><div class="scrapbook-note"><span class="note-pin"></span><p>Happy Birthday Honeyyyyyyyyyyyyyyy</p></div><div id="photo-collage" class="photo-collage" tabindex="0" aria-label="Birthday photo collage"></div><div id="gallery-controls" class="scrapbook-controls"></div>'+musicControl;
  }
  function photo(){
    panel.innerHTML=boardMarkup();
    const collage=panel.querySelector('#photo-collage');
    const first=firstPage*6;
    collage.innerHTML=Array.from({length:6},(_,slot)=>{
      const item=photos[first+slot];
      const image=item?.src?'<img draggable="false" src="'+esc(item.src)+'" alt="Birthday photo">':'<div class="photo-placeholder" aria-label="Photo slot"><span>♡</span></div>';
      return '<figure class="photo-card photo-card-'+slot+'">'+image+'</figure>';
    }).join('');
    const controls=panel.querySelector('#gallery-controls');
    controls.innerHTML=button('Open the letter','forward');
    on('forward',letter);bindMusic();
  }
  function letter(){
    panel.innerHTML='<div class="scrapbook-letter"><article class="paper" tabindex="-1"><h2>For you, always</h2><div class="lettertext">'+esc(gift.letter||'Happy birthday, my love. I hope today feels as special as you make every day feel for me.')+'</div><p class="signature">'+esc(gift.signoff||'With love ♡')+'</p></article>'+button('Back to photos','photos',true)+'</div>'+musicControl;
    panel.querySelector('article').focus();on('photos',photo);bindMusic();
  }
  photo();
  audio.play().then(()=>{const play=document.querySelector('#music');if(play)play.hidden=true;}).catch(()=>{const play=document.querySelector('#music');if(play){play.textContent='Tap to play music';play.hidden=false;}});
}
async function admin(){
  try{const {gift,link}=await request('/api/setup');edit(gift,link);}
  catch{
    render(title('Behind the','envelope.')+'<form id="login"><label>Setup password<input type="password" name="password" autocomplete="current-password" required></label><button class="primary">Sign in</button><p role="status" id="error"></p></form>','PRIVATE SETUP');
    document.querySelector('#login').onsubmit=async e=>{e.preventDefault();try{await request('/api/login',{password:e.target.elements.password.value});admin();}catch(err){document.querySelector('#error').textContent=err.message;}};
  }
}
function edit(gift,link){
  const field=(label,name,type='text',value=gift[name])=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" required></label>';
  const imageTypes='image/jpeg,image/png,image/webp,image/gif';
  const file=(label,id,accept)=>'<label>'+label+'<input id="'+id+'" type="file" accept="'+accept+'"></label>';
  let photoSlots=[gift.cover,...(gift.gallery||[])].slice(0,6);
  while(photoSlots.length<6)photoSlots.push(null);
  render(title('Wrap her','birthday gift.')+'<form id="edit"><div class="grid">'+field('Her name','name')+field('Nickname','nickname')+'<label>Envelope password (choose a date)<input name="passcode" type="date" value="'+esc(gift.passcode||'2006-12-06')+'" required></label></div><p class="hint">The share link opens the envelope immediately. Only someone with the passcode date can open the surprise. Preview the gift before sharing it.</p><fieldset><legend>Photos</legend><p class="hint">Upload one photo into each of these six slots.</p><div id="photo-slots" class="photo-slots"></div></fieldset><label>Birthday letter<textarea name="letter" rows="7" maxlength="15000">'+esc(gift.letter)+'</textarea></label><label>Sign-off<input name="signoff" maxlength="100" value="'+esc(gift.signoff)+'"></label><fieldset><legend>Music</legend>'+file('Upload required music','music','audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/webm')+'<div id="music-list"></div></fieldset><div class="actions"><button class="primary">Save gift</button><a class="soft" href="/preview">Preview all screens</a><a class="soft" href="/preview?finale=1">Preview ending</a></div><p id="notice" role="status"></p></form><div class="share"><label>Your share link<input id="share" readonly value="'+esc(location.origin+link)+'"></label>'+button('Copy link','copy',true)+'</div>','PRIVATE SETUP','setup');
  const form=document.querySelector('#edit'), notice=document.querySelector('#notice');
  on('copy',async()=>{try{await navigator.clipboard.writeText(document.querySelector('#share').value);notice.textContent='Link copied.';}catch{document.querySelector('#share').select();notice.textContent='Select and copy the highlighted link.';}});
  let reading=0;
  function saveButton(){return form.querySelector('button[type="submit"], .actions button');}
  function renderPhotoSlots(){
    const container=document.querySelector('#photo-slots');
    container.innerHTML=photoSlots.map((item,index)=>'<div class="photo-slot"><label>Photo '+(index+1)+'<input id="photo-'+index+'" type="file" accept="'+imageTypes+'"></label><div class="slot-preview">'+(item?'<img src="'+esc(item.data)+'" alt="Photo slot '+(index+1)+' preview"><button type="button" data-remove-photo="'+index+'">Remove</button>':'<span>Empty slot</span>')+'</div></div>').join('');
    photoSlots.forEach((_,index)=>{
      document.querySelector('#photo-'+index).onchange=async e=>{
        const picked=e.target.files[0];e.target.value='';
        if(!picked)return;
        reading++;saveButton().disabled=true;
        try{
          if(picked.size>5_900_000)throw Error('Each upload must be under 6 MB.');
          const entry=await new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onload=()=>resolve({data:String(reader.result),caption:photoSlots[index]?.caption||''});
            reader.onerror=()=>reject(Error('File could not be read.'));
            reader.readAsDataURL(picked);
          });
          photoSlots[index]=entry;notice.textContent='Upload ready. Save to apply it.';renderPhotoSlots();
        }catch(err){notice.textContent=err.message;}
        finally{if(!--reading)saveButton().disabled=false;}
      };
    });
    container.querySelectorAll('[data-remove-photo]').forEach(button=>button.onclick=()=>{
      photoSlots[Number(button.dataset.removePhoto)]=null;
      notice.textContent='Photo removed. Save to apply it.';renderPhotoSlots();
    });
  }
  function rows(){
    const list=document.querySelector('#music-list');
    list.innerHTML=gift.music?'<div class="upload-row"><span>Music uploaded</span><button type="button" data-remove-music aria-label="Remove music">×</button></div>':'';
    list.querySelector('[data-remove-music]')?.addEventListener('click',()=>{gift.music=null;rows();});
  }
  document.querySelector('#music').onchange=async e=>{
    const picked=e.target.files[0];e.target.value='';
    if(!picked)return;
    reading++;saveButton().disabled=true;
    try{
      if(picked.size>5_900_000)throw Error('Each upload must be under 6 MB.');
      gift.music=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve({data:String(reader.result).replace('data:audio/x-wav;','data:audio/wav;').replace('data:audio/x-m4a;','data:audio/mp4;'),caption:''});
        reader.onerror=()=>reject(Error('File could not be read.'));
        reader.readAsDataURL(picked);
      });
      notice.textContent='Upload ready. Save to apply it.';rows();
    }catch(err){notice.textContent=err.message;}
    finally{if(!--reading)saveButton().disabled=false;}
  };
  renderPhotoSlots();rows();
  form.onsubmit=async e=>{
    e.preventDefault();if(reading)return;
    if(!gift.music){notice.textContent='Upload music before saving the gift.';document.querySelector('#music').focus();return;}
    saveButton().disabled=true;
    const fields=Object.fromEntries([...new FormData(form)].filter(([,v])=>typeof v==='string'));
    try{
      const data={...gift,...fields,cover:photoSlots[0],gallery:photoSlots.slice(1)};
      if(JSON.stringify(data).length>39_500_000)throw Error('Total uploads are too large. Use smaller photos or audio.');
      await request('/api/setup',data);
      const saved=await request('/api/setup');gift=saved.gift;
      photoSlots=[gift.cover,...gift.gallery].slice(0,6);
      while(photoSlots.length<6)photoSlots.push(null);
      renderPhotoSlots();
      notice.textContent='Saved. Your share link is ready.';
    }catch(err){notice.textContent=err.message;}
    finally{saveButton().disabled=false;}
  };
}
async function start(){
  if(location.pathname==='/setup'||location.pathname.startsWith('/setup/')){admin();return;}
  if(location.pathname==='/'){
    render(title('A little','secret.')+'<p>Open the private gift link to begin.</p><a class="soft" href="/setup">Set up your gift</a>');return;
  }
  try{
    status=await request(api+'/status');
    if(preview&&new URLSearchParams(location.search).has('finale')){openFinale();return;}
    draw();
  }catch(err){render('<h1>This gift is <em>sealed.</em></h1><p>'+esc(err.message)+'</p>');}
}
start();
