const app=document.querySelector('#app'), tools=document.querySelector('#tools');
const preview=location.pathname==='/preview', api='/api'+location.pathname;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let status, step=0, heartTimer, giveUpTimer, messageTimer, audio, candleAudio, preloadedCandleAudio, candleMusicLoad, preloadedAudio, preloadedImages=[], finaleLoad, version=0, quizQuestion=0, quizWrong=0;
async function request(path,data){
  const res=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result=await res.json(); if(!res.ok)throw Error(result.error); return result;
}
const button=(text,id='next',soft=false)=>'<button type="button" class="'+(soft?'soft':'primary')+'" id="'+id+'">'+text+'</button>';
const on=(id,fn)=>{const el=document.getElementById(id);if(el)el.onclick=fn;};
function render(html,kicker='',className=''){
  clearInterval(heartTimer);clearTimeout(giveUpTimer);clearTimeout(messageTimer);document.body.classList.remove('blackout');
  if(candleAudio){candleAudio.pause();candleAudio=null;}
  document.body.classList.toggle('finale-open',className==='finale');
  app.innerHTML='<section tabindex="-1" class="scene '+className+'">'+(kicker?'<div class="kicker">'+kicker+'</div>':'')+html+'</section>';
  app.firstElementChild.focus({preventScroll:true});window.scrollTo(0,0);
}
function header(){
  tools.innerHTML='';
}
const envelope=(label,id)=>'<button class="envelope" id="'+id+'" aria-label="'+label+'"><span class="flap"></span><span class="seal">♥</span><span class="address">'+label+'</span></button>';
const title=(first,last)=>'<h1>'+first+'<em>'+last+'</em></h1>';
function preloadFinale(gift){
  preloadedImages=[gift.cover,...gift.gallery].filter(item=>item?.src).map(item=>{const image=new Image();image.decoding='async';image.fetchPriority='high';image.src=item.src;return image;});
  const imageReady=Promise.all(preloadedImages.map(image=>image.decode()));
  if(gift.music){
    if(preloadedAudio){preloadedAudio.pause();preloadedAudio.removeAttribute('src');preloadedAudio.load();}
    preloadedAudio=new Audio();
    preloadedAudio.preload='auto';
    preloadedAudio.src=gift.music;
    preloadedAudio.load();
  }
  return imageReady;
}
function loadFinale(){
  if(!finaleLoad){
    finaleLoad=request(api+'/finale')
      .then(async gift=>{await preloadFinale(gift);return {gift};})
      .catch(error=>({error}));
  }
  return finaleLoad;
}
function loadCandleMusic(){
  if(!candleMusicLoad){
    candleMusicLoad=request(api+'/candle-music')
      .then(({music})=>{
        if(!music)return {player:null};
        const player=new Audio(music);player.loop=true;player.preload='auto';player.load();
        preloadedCandleAudio=player;
        return {player};
      })
      .catch(error=>({error}));
  }
  return candleMusicLoad;
}
function draw(){
  header();
  const next=()=>{step++;draw();};
  const response=html=>{document.querySelector('#response').innerHTML=html;on('next',next);};
  if(step===0){
    render(title('A little surprise for','my favourite person 💖')+'<p>Kuch toh special hai tumhare liye… 🤭</p><p>But pehle envelope unlock karna padega, madam ji. 😏🔐</p>'+envelope('Open your surprise 💌','open')+'<div id="response"></div>');
    on('open',()=>{const el=document.querySelector('#open');el.classList.add('opened');el.disabled=true;response('<p>Enter the passcode date to open your surprise.</p><form id="unlock-form"><label>Unlock date<input name="passcode" type="date" required></label><button class="primary">Unlock the envelope</button><p id="pass-error" role="status"></p></form>');document.querySelector('[name="passcode"]').focus();document.querySelector('#unlock-form').onsubmit=async e=>{e.preventDefault();const submit=e.target.querySelector('button');submit.disabled=true;try{await request(api+'/passcode',{passcode:e.target.elements.passcode.value});step=1;draw();loadFinale();loadCandleMusic();}catch(err){document.querySelector('#pass-error').textContent=err.message;submit.disabled=false;}};});
  }else if(step===1){
    const messages=[
      'You know what I absolutely love? Your smile. 🥹💗\n\nIt doesn\'t matter how bad my day is, one smile from you and suddenly everything feels better. 🫠❤️\n\nZara sa muskura diya karo yaar… kya pata kisi ka din achha ho jaaye. 😏🌸',
      'I love how crazy and silly we can be together. 😂💗\n\nOur random conversations deserve their own comedy show. 🤣\n\nWaise pagal toh tum pehle se thi, bas ab main bhi tumhare saath pagal ho gaya hoon. 😭😂❤️',
      'Even the most ordinary moments become special when I\'m with you. 🥰✨\n\nKabhi kabhi lagta hai, bas tumse baatein karta rahun aur waqt thoda dheere chale. 🥺🫶'
    ];
    render(title('Catch my heart,','if you can! 💘')+'<div class="playfield"><button class="heart" aria-label="Catch heart 1">♥</button></div><p class="heart-message" aria-live="polite" aria-atomic="true"></p><div id="response"></div><div id="give-up"></div>');
    let count=0,showingMessage=false;const heart=app.querySelector('.heart');
    const field=app.querySelector('.playfield');
    const move=()=>{if(showingMessage)return;heart.style.left=Math.round(Math.random()*Math.max(0,field.clientWidth-heart.offsetWidth))+'px';heart.style.top=Math.round(Math.random()*Math.max(0,field.clientHeight-heart.offsetHeight))+'px';};
    const freeze=()=>{const bounds=field.getBoundingClientRect(),box=heart.getBoundingClientRect();heart.style.transition='none';heart.style.left=(box.left-bounds.left)+'px';heart.style.top=(box.top-bounds.top)+'px';};
    const startHeart=()=>{
      showingMessage=false;
      heart.disabled=false;
      heart.setAttribute('aria-label','Catch heart '+(count+1));
      heart.style.transition='';
      field.classList.remove('is-paused');
      move();
      heartTimer=setInterval(move,650);
      giveUpTimer=setTimeout(()=>{
        const container=document.querySelector('#give-up');
        if(!container)return;
        container.innerHTML='<p class="hint" role="status">Need a hand with this heart?</p>'+button('Give up this heart ➡️','give-up-hearts',true);
        on('give-up-hearts',showHeartMessage);
      },20_000);
    };
    const showHeartMessage=()=>{
      if(showingMessage)return;
      showingMessage=true;
      clearInterval(heartTimer);clearTimeout(giveUpTimer);
      freeze();
      field.classList.add('is-paused');
      heart.disabled=true;
      document.querySelector('#give-up').innerHTML='';
      const message=app.querySelector('.heart-message');
      message.classList.remove('is-fading');
      const last=count===messages.length-1;
      const response=document.querySelector('#response');
      const showContinueButton=()=>{
        response.innerHTML=button(last?'Aage chalein, madam ji? 😏💕':'Next heart 💘','heart-next');
        document.querySelector('#heart-next').focus();
        on('heart-next',()=>{
          count++;
          if(last){step=2;draw();return;}
          message.textContent='';response.innerHTML='';document.querySelector('#give-up').innerHTML='';
          startHeart();
        });
      };
      message.textContent=messages[count];
      showContinueButton();
    };
    heart.onclick=showHeartMessage;
    startHeart();
  }else if(step===2){
    render(title('Chalo, ab tumhari','baari! 😏🎮')+'<p>I know how much you love asking questions, but today you\'re the one getting tested. 😂💗</p><p>Dekhte hain meri Jaan ko hamari kahani kitni yaad hai. 👀</p>'+button('Challenge accepted 🎮','begin'));
    on('begin',()=>{quizQuestion=0;quizWrong=0;step=3;draw();});
  }else if(step===3){
    const questions=[
      {text:'When did our beautiful story begin? 💖',options:['7 Nov','8 Nov','11 Nov','10 Nov'],answer:1,correct:'Awww, you remember! 🥹❤️\n\nMeri Jaan ko sab yaad hai. Love you Honeyyyyyyyyyyyyyyyyy! 😘💗'},
      {text:'When did we finally confess our feelings? 🫣❤️',options:['21 Nov','22 Nov','23 Nov','24 Nov'],answer:1,correct:'That day will always have a special place in my heart. 🥹💞\n\nAur us din meri smile dekhne layak thi. 🤭❤️'},
      {text:'What do I love the most? 😏',options:['Cricket 🏏','You 🥰','Games 🎮','Movies 🎬'],answer:1,correct:'Obviously YOU! 😘❤️\n\nCricket is my favourite game, but you\'re my favourite person.\n\nCompetition hi nahi hai, madam ji. 😏🫶'}
    ];
    const funny=['Arey madam ji, thoda dhyaan se! 😂💗','Itni jaldi bhool gayi? 🥺😂','Galat jawab! Ek aur chance meri Jaan. 😏💕','Last chance… ab toh sahi bata do! 😂❤️'];
    const q=questions[quizQuestion];
    render(title('Love','Quiz 💭')+'<p class="question-number">Question '+(quizQuestion+1)+' of 3</p><p class="question">'+q.text+'</p><div class="choices">'+q.options.map((text,i)=>'<button class="choice" data-answer="'+i+'">'+text+'</button>').join('')+'</div><p id="quiz-feedback" role="status"></p><div id="response"></div>');
    app.querySelectorAll('.choice').forEach(el=>el.onclick=()=>{const choice=Number(el.dataset.answer);el.disabled=true;if(choice===q.answer){app.querySelectorAll('.choice').forEach(option=>option.disabled=true);app.querySelector('#quiz-feedback').textContent=q.correct;const last=quizQuestion===questions.length-1;document.querySelector('#response').innerHTML=button(last?'Continue to the surprise 🎁':'Next question ➡️');on('next',()=>{if(last){step=4;}else quizQuestion++;quizWrong=0;draw();});}else{const lastWrongMessage=quizWrong===2?'\n\n'+funny[3]:'';app.querySelector('#quiz-feedback').textContent=funny[Math.min(quizWrong,2)]+lastWrongMessage;quizWrong++;}});
  }else if(step===4){
    const messages=[
      'If I had a thousand lives, I\'d still choose you in every single one. 🌍✨\n\nAur har baar tumhe pataane ki responsibility bhi meri. 😏😂❤️',
      'You are the person I had been waiting for all this time. 🥹💗\n\nKabhi socha nahi tha ki koi meri life mein aakar itna important ban jayega. 🫂❤️',
      'I want to see you achieve every single dream you\'ve ever had. 🌟\n\nTum bas apne sapne poore karna, meri Jaan. Tumhari har jeet par sabse zyada khush main hounga. 🥹🫶'
    ];
    render(title('Pop the balloons,','Jaan! 🎈💗')+'<p>Har balloon mein tumhare liye ek chhota sa message chhupa hai. 🤭💌</p><div class="play">'+messages.map((_,i)=>'<button class="balloon" aria-label="Pop balloon '+(i+1)+'"></button>').join('')+'</div><p class="heart-message" role="status" aria-atomic="true"></p><div id="response"></div>');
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
            if(count===balloons.length){response(button('Make a wish, Birthday Girl ✨🎂'));document.querySelector('#next').focus();}
            else{showingMessage=false;balloons[count].classList.remove('is-locked');balloons[count].disabled=false;}
          },650);
        },9000);
      };
    });
  }else if(step===5){
    const current=++version;
    render(title('Make a wish,','my love. 🌠❤️')+'<p>Close your eyes for a second and wish for something beautiful. 🥹✨</p><p>Aur haan, ek wish mere liye bhi maang lena. 🤭💗</p><div class="cake"><button id="wish" class="candle" aria-label="Blow out the candle 🕯️🎂"><span class="flame"></span><span class="wick"></span></button><div class="icing"></div><div class="cake-base"></div><div class="plate"></div></div><button type="button" class="soft" id="candle-music-play" hidden>Play birthday music 🎵</button><p class="candle-action" id="candle-status" role="status">Blow out the candle 🕯️🎂</p>');
    const candleStatus=document.querySelector('#candle-status'),musicButton=document.querySelector('#candle-music-play');
    const startCandleMusic=player=>{
      if(current!==version)return;
      if(!player){candleStatus.textContent='No candle music has been uploaded yet.';return;}
      preloadedCandleAudio=null;candleAudio=player;
      candleAudio.play().then(()=>{musicButton.hidden=true;},error=>{
        if(current!==version)return;
        musicButton.hidden=false;
        candleStatus.textContent=error.name==='NotAllowedError'?'Autoplay was blocked. Tap to play the birthday music.':'Birthday music could not play: '+error.message;
      });
    };
    if(preloadedCandleAudio)startCandleMusic(preloadedCandleAudio);
    else{
      candleStatus.textContent='Loading birthday music…';
      loadCandleMusic().then(result=>{
        if(current!==version)return;
        if(result.error){candleStatus.textContent='Birthday music could not load: '+result.error.message;return;}
        startCandleMusic(result.player);
      });
    }
    on('candle-music-play',async()=>{
      if(!candleAudio)return;
      try{await candleAudio.play();musicButton.hidden=true;candleStatus.textContent='Blow out the candle 🕯️🎂';}
      catch(error){candleStatus.textContent='Birthday music could not play: '+error.message;}
    });
    on('wish',()=>{
      const transition=++version;
      document.querySelector('#wish').disabled=true;
      if(candleAudio){candleAudio.pause();candleAudio=null;}
      document.body.classList.add('blackout');
      setTimeout(()=>{if(transition===version){step=6;draw();}},matchMedia('(prefers-reduced-motion: reduce)').matches?150:1050);
    });
  }else reveal();
}
function reveal(){
  render('<div class="emblem">♡</div>'+title('THE LITTLE SECRET','🤫💖')+'<p>Surpriseeeeeee! 🥳🎉</p><p>Itni mehnat ki hai madam ke liye… ab toh ek kiss banti hai. 😏😘</p>'+button('Preparing your surprise…','final')+'<p id="final-status" role="status">Getting your photos and music ready…</p>');
  const control=document.querySelector('#final');
  control.disabled=true;
  let readyGift;
  loadFinale().then(result=>{
    if(!control.isConnected)return;
    if(result.error){
      finaleLoad=null;
      document.querySelector('#final-status').textContent=result.error.message;
      control.textContent='Retry loading surprise';
      control.disabled=false;
      return;
    }
    readyGift=result.gift;
    document.querySelector('#final-status').textContent=preloadedAudio?.readyState>=HTMLMediaElement.HAVE_FUTURE_DATA?'Your photos and music are ready!':'Your photos are ready. Music is loading in the background.';
    control.textContent='Show me my surprise 🎁';
    control.disabled=false;
  });
  on('final',()=>{
    if(readyGift)finale(readyGift);
    else openFinale();
  });
}
async function openFinale(){
  const current=++version;
  try{
    const result=await loadFinale();
    if(current!==version)return;
    if(result.error){finaleLoad=null;throw result.error;}
    finale(result.gift);
  }
  catch(err){if(current!==version)return;render(title('Still','sealed.')+'<p>'+esc(err.message)+'</p>'+button('Try again','final'));on('final',openFinale);}
}
function finale(gift){
  const photos=[gift.cover,...gift.gallery];
  const firstPage=Math.min(1,Math.max(0,Math.ceil(photos.length/6)-1));
  header();
  render('<div id="polaroids" class="scrapbook"></div>','', 'finale');
  const panel=document.querySelector('#polaroids');
  const musicControl='<div class="scrapbook-music"><button type="button" class="soft" id="music" hidden>Tap to play music</button></div>';
  audio=preloadedAudio||new Audio(gift.music);preloadedAudio=null;preloadedImages=[];audio.loop=true;audio.preload='auto';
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
    return '<div class="scrapbook-hearts" aria-hidden="true">'+Array.from({length:8},()=>'<i>♥</i>').join('')+'</div><div class="scrapbook-note"><span class="note-pin"></span><p>Happiest Birthday, Honeyyyyyyyyyyyyyyy! 🎂😘❤️</p><p>Your smile is my favourite view, your voice is my favourite sound, and being with you is my favourite feeling. 🥹💗</p><p>Itni pyaari lagti ho yaar, kya hi bolun ab. 😩❤️🧿</p></div><div id="photo-collage" class="photo-collage" tabindex="0" aria-label="Birthday photo collage"></div><div id="gallery-controls" class="scrapbook-controls"></div>'+musicControl;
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
    controls.innerHTML=button('Open your love letter 💌','forward');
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
  const maxPhotoSize=5_900_000,maxMusicSize=20_000_000;
  const file=(label,id,accept)=>'<label>'+label+'<input id="'+id+'" type="file" accept="'+accept+'"></label>';
  let photoSlots=[gift.cover,...(gift.gallery||[])].slice(0,6);
  while(photoSlots.length<6)photoSlots.push(null);
  render(title('Wrap her','birthday gift.')+'<form id="edit"><div class="grid">'+field('Her name','name')+field('Nickname','nickname')+'<label>Envelope password (choose a date)<input name="passcode" type="date" value="'+esc(gift.passcode||'2006-12-06')+'" required></label></div><p class="hint">The share link opens the envelope immediately. Only someone with the passcode date can open the surprise. Save the settings now and add photos or music later; music is required before the finale can open.</p><fieldset><legend>Photos</legend><p class="hint">Choose a photo, drag to position, adjust zoom, then save the crop for each slot.</p><div id="photo-slots" class="photo-slots"></div></fieldset><label>Birthday letter<textarea name="letter" rows="7" maxlength="15000">'+esc(gift.letter)+'</textarea></label><label>Sign-off<input name="signoff" maxlength="100" value="'+esc(gift.signoff)+'"></label><fieldset><legend>Music</legend>'+file('Choose music (up to 20 MB) to preview or replace (required for the finale)','music','audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/webm')+'<div id="music-list"></div></fieldset><fieldset><legend>Candle music</legend><p class="hint">Optional: This track plays automatically when the birthday wish screen opens.</p>'+file('Choose candle music (up to 20 MB)','candle-music','audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/webm')+'<div id="candle-music-list"></div></fieldset><div class="actions"><button class="primary">Save gift</button><a class="soft" href="/preview">Preview all screens</a><a class="soft" href="/preview?finale=1">Preview ending</a></div><p id="notice" role="status"></p></form><div class="share"><label>Your share link<input id="share" readonly value="'+esc(location.origin+link)+'"></label>'+button('Copy link','copy',true)+'</div><dialog id="crop-dialog" class="crop-dialog" aria-labelledby="crop-title"><div class="crop-content"><h2 id="crop-title">Adjust photo</h2><p class="hint">Drag the photo to position it. Use the slider to zoom.</p><div id="crop-stage" class="crop-stage" aria-label="Crop preview; drag to adjust position"><canvas id="crop-canvas"></canvas></div><label class="crop-zoom">Zoom<input id="crop-zoom" type="range" min="1" max="3" step="0.01" value="1"></label><p id="crop-status" role="status"></p><div class="crop-actions"><button type="button" class="soft" id="crop-cancel">Cancel</button><button type="button" class="primary" id="crop-save">Save crop</button></div></div></dialog>','PRIVATE SETUP','setup');
  const form=document.querySelector('#edit'), notice=document.querySelector('#notice');
  form.querySelector('p.hint').textContent=gift.candleMusic?'Only the birthday letter is editable. Photos and music remain private and fixed.':'The birthday letter is editable. Add and save the candle track once to lock the remaining media.';
  on('copy',async()=>{try{await navigator.clipboard.writeText(document.querySelector('#share').value);notice.textContent='Link copied.';}catch{document.querySelector('#share').select();notice.textContent='Select and copy the highlighted link.';}});
  let reading=0;
  const photoCropDialog=document.querySelector('#crop-dialog'),cropStage=document.querySelector('#crop-stage'),cropCanvas=document.querySelector('#crop-canvas'),cropZoomInput=document.querySelector('#crop-zoom');
  const cropWidths=[.32,.35,.4,.33,.35,.33],cropHeights=[.22,.24,.28,.2,.21,.15];
  let cropImage=null,cropUrl=null,cropSlot=-1,cropZoom=1,cropOffsetX=0,cropOffsetY=0,cropDrag=null;
  let pendingMusicFile=null,pendingMusicUrl=null,musicPreviewUrl=gift.music?.url||gift.music?.data||null;
  let pendingCandleMusicFile=null,pendingCandleMusicUrl=null,candleMusicPreviewUrl=gift.candleMusic?.url||gift.candleMusic?.data||null;
  function saveButton(){return form.querySelector('button[type="submit"], .actions button');}
  function lockFixedFields(){
    const candleTrackNeeded=!gift.candleMusic;
    form.querySelectorAll('input,textarea,button').forEach(control=>{
      if(control.name==='letter'||control.type==='submit')return;
      if(candleTrackNeeded&&(control.id==='candle-music'||control.closest('#candle-music-list')))return;
      control.disabled=true;
    });
  }
  function cropRatio(index){
    const boardWidth=Math.min(window.innerWidth,560),boardHeight=window.innerHeight;
    return Math.max(.5,Math.min(2.5,(boardWidth*cropWidths[index]-10)/(boardHeight*cropHeights[index]-25)));
  }
  function drawCrop(){
    if(!cropImage||!cropStage.clientWidth||!cropCanvas.getContext)return;
    const ratio=cropRatio(cropSlot),maxDimension=1200;
    cropStage.style.width=Math.min(380,photoCropDialog.clientWidth-40,window.innerHeight*.52*ratio)+'px';
    cropStage.style.aspectRatio=String(ratio);
    cropCanvas.width=Math.round(ratio>=1?maxDimension:maxDimension*ratio);
    cropCanvas.height=Math.round(ratio>=1?maxDimension/ratio:maxDimension);
    cropCanvas.style.aspectRatio=String(ratio);
    const context=cropCanvas.getContext('2d');
    if(!context)throw Error('Photo crop is unavailable in this browser.');
    const fitScale=Math.max(cropCanvas.width/cropImage.naturalWidth,cropCanvas.height/cropImage.naturalHeight),scale=fitScale*cropZoom;
    const width=cropImage.naturalWidth*scale,height=cropImage.naturalHeight*scale;
    const factor=cropCanvas.width/cropStage.clientWidth;
    let left=(cropCanvas.width-width)/2+cropOffsetX*factor,top=(cropCanvas.height-height)/2+cropOffsetY*factor;
    left=Math.max(cropCanvas.width-width,Math.min(0,left));top=Math.max(cropCanvas.height-height,Math.min(0,top));
    context.clearRect(0,0,cropCanvas.width,cropCanvas.height);
    context.drawImage(cropImage,left,top,width,height);
  }
  function closeCrop(){
    if(photoCropDialog.open)photoCropDialog.close();
    else if(cropUrl)URL.revokeObjectURL(cropUrl);
    cropUrl=null;cropImage=null;cropDrag=null;cropSlot=-1;
  }
  async function openCrop(index,fileOrItem){
    let file;
    if(fileOrItem instanceof File)file=fileOrItem;
    else{
      const response=await fetch(fileOrItem.previewUrl||fileOrItem.url||fileOrItem.data);
      if(!response.ok)throw Error('Could not load this photo. Try uploading it again.');
      file=await response.blob();
    }
    cropSlot=index;cropUrl=URL.createObjectURL(file);cropZoom=1;cropOffsetX=0;cropOffsetY=0;cropZoomInput.value='1';
    cropImage=await new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Could not open this photo.'));image.src=cropUrl;
    });
    document.querySelector('#crop-title').textContent='Adjust photo '+(index+1);
    document.querySelector('#crop-status').textContent='';
    document.querySelector('#crop-save').disabled=false;
    photoCropDialog.showModal();drawCrop();
  }
  photoCropDialog.addEventListener('close',()=>{
    if(cropUrl)URL.revokeObjectURL(cropUrl);
    cropUrl=null;cropImage=null;cropDrag=null;cropSlot=-1;
  });
  on('crop-cancel',closeCrop);
  cropZoomInput.oninput=()=>{cropZoom=Number(cropZoomInput.value);drawCrop();};
  cropStage.onpointerdown=e=>{
    if(!cropImage)return;
    cropDrag={x:e.clientX,y:e.clientY,offsetX:cropOffsetX,offsetY:cropOffsetY};
    cropStage.setPointerCapture(e.pointerId);
  };
  cropStage.onpointermove=e=>{
    if(!cropDrag)return;
    cropOffsetX=cropDrag.offsetX+e.clientX-cropDrag.x;cropOffsetY=cropDrag.offsetY+e.clientY-cropDrag.y;drawCrop();
  };
  cropStage.onpointerup=()=>{cropDrag=null;};
  document.querySelector('#crop-save').onclick=async()=>{
    const control=document.querySelector('#crop-save'),status=document.querySelector('#crop-status');
    if(!cropImage||cropSlot<0)return;
    control.disabled=true;reading++;saveButton().disabled=true;
    try{
      drawCrop();
      const blob=await new Promise(resolve=>cropCanvas.toBlob(resolve,'image/jpeg',.9));
      if(!blob)throw Error('Could not create the cropped photo.');
      const entry={...await uploadMedia(blob,'photo'),previewUrl:URL.createObjectURL(blob),caption:photoSlots[cropSlot]?.caption||''};
      photoSlots[cropSlot]=entry;
      notice.textContent='Crop saved to the slot. Save the gift to apply it.';
      closeCrop();renderPhotoSlots();
    }catch(err){status.textContent=err.message;control.disabled=false;}
    finally{if(!--reading)saveButton().disabled=false;}
  };
  function renderPhotoSlots(){
    const container=document.querySelector('#photo-slots');
    container.innerHTML=photoSlots.map((item,index)=>'<div class="photo-slot"><label>Photo '+(index+1)+'<input id="photo-'+index+'" type="file" accept="'+imageTypes+'"></label><div class="slot-preview">'+(item?'<img src="'+esc(item.previewUrl||item.url||item.data)+'" alt="Photo slot '+(index+1)+' preview"><div class="slot-actions"><button type="button" data-edit-photo="'+index+'">Adjust crop</button><button type="button" data-remove-photo="'+index+'">Remove</button></div>':'<span>Empty slot</span>')+'</div></div>').join('');
    photoSlots.forEach((_,index)=>{
      document.querySelector('#photo-'+index).onchange=async e=>{
        const picked=e.target.files[0];e.target.value='';
        if(!picked)return;
        if(picked.size>maxPhotoSize){notice.textContent='Each photo must be under 6 MB.';return;}
        try{await openCrop(index,picked);}catch(err){notice.textContent=err.message;closeCrop();}
      };
    });
    container.querySelectorAll('[data-edit-photo]').forEach(button=>button.onclick=async()=>{
      const index=Number(button.dataset.editPhoto);
      try{await openCrop(index,photoSlots[index]);}catch(err){notice.textContent=err.message;closeCrop();}
    });
    container.querySelectorAll('[data-remove-photo]').forEach(button=>button.onclick=()=>{
      const index=Number(button.dataset.removePhoto);
      if(photoSlots[index]?.previewUrl)URL.revokeObjectURL(photoSlots[index].previewUrl);
      photoSlots[index]=null;
      notice.textContent='Photo removed. Save to apply it.';renderPhotoSlots();
    });
  }
  async function uploadMedia(file,kind){
    const type=file.type.replace('audio/x-wav','audio/wav').replace('audio/x-m4a','audio/mp4');
    const response=await fetch('/api/setup/upload?kind='+kind,{method:'POST',headers:{'Content-Type':type},body:file});
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'Upload failed.');
    return result;
  }
  function rows(){
    const list=document.querySelector('#music-list');
    const source=pendingMusicUrl||musicPreviewUrl;
    list.innerHTML=(source?'<div class="music-review"><audio controls preload="metadata" src="'+esc(source)+'">Your browser cannot preview this audio.</audio></div>':'')+(pendingMusicFile?'<p class="hint">Review the selected track, then save it to the gift.</p><div class="music-actions"><button type="button" class="primary" id="save-music">Save music</button><button type="button" class="soft" id="cancel-music">Cancel selection</button></div>':gift.music?'<p class="hint">Music saved in this setup. Save the gift to apply changes.</p><button type="button" class="soft" id="remove-music">Remove music</button>':'<p class="hint">No music selected. Music is required before the finale can open.</p>');
    on('save-music',savePendingMusic);
    on('cancel-music',cancelPendingMusic);
    on('remove-music',removeMusic);
  }
  function candleMusicRows(){
    const list=document.querySelector('#candle-music-list');
    const source=pendingCandleMusicUrl||candleMusicPreviewUrl;
    list.innerHTML=(source?'<div class="music-review"><audio controls preload="metadata" src="'+esc(source)+'">Your browser cannot preview this audio.</audio></div>':'')+(pendingCandleMusicFile?'<p class="hint">Review the selected candle track, then save it.</p><div class="music-actions"><button type="button" class="primary" id="save-candle-music">Save candle music</button><button type="button" class="soft" id="cancel-candle-music">Cancel selection</button></div>':gift.candleMusic?'<p class="hint">Candle music saved. Save the gift to apply changes.</p><button type="button" class="soft" id="remove-candle-music">Remove candle music</button>':'<p class="hint">No candle music selected. This track is optional.</p>');
    on('save-candle-music',savePendingCandleMusic);
    on('cancel-candle-music',cancelPendingCandleMusic);
    on('remove-candle-music',removeCandleMusic);
  }
  function cancelPendingMusic(){
    pendingMusicFile=null;
    if(pendingMusicUrl)URL.revokeObjectURL(pendingMusicUrl);
    pendingMusicUrl=null;rows();
  }
  function removeMusic(){
    gift.music=null;pendingMusicFile=null;
    if(pendingMusicUrl)URL.revokeObjectURL(pendingMusicUrl);
    if(musicPreviewUrl?.startsWith('blob:'))URL.revokeObjectURL(musicPreviewUrl);
    pendingMusicUrl=null;musicPreviewUrl=null;rows();notice.textContent='Music removed. Save the gift to apply changes.';
  }
  function cancelPendingCandleMusic(){
    pendingCandleMusicFile=null;
    if(pendingCandleMusicUrl)URL.revokeObjectURL(pendingCandleMusicUrl);
    pendingCandleMusicUrl=null;candleMusicRows();
  }
  function removeCandleMusic(){
    gift.candleMusic=null;pendingCandleMusicFile=null;
    if(pendingCandleMusicUrl)URL.revokeObjectURL(pendingCandleMusicUrl);
    if(candleMusicPreviewUrl?.startsWith('blob:'))URL.revokeObjectURL(candleMusicPreviewUrl);
    pendingCandleMusicUrl=null;candleMusicPreviewUrl=null;candleMusicRows();notice.textContent='Candle music removed. Save the gift to apply changes.';
  }
  async function savePendingMusic(){
    if(!pendingMusicFile)return;
    const control=document.querySelector('#save-music'),selectedFile=pendingMusicFile,previewUrl=pendingMusicUrl;
    control.disabled=true;reading++;saveButton().disabled=true;
    try{
      if(selectedFile.size>maxMusicSize)throw Error('Music must be under 20 MB.');
      gift.music={...await uploadMedia(selectedFile,'music'),caption:''};
      if(musicPreviewUrl?.startsWith('blob:'))URL.revokeObjectURL(musicPreviewUrl);
      musicPreviewUrl=previewUrl;pendingMusicFile=null;pendingMusicUrl=null;
      notice.textContent='Music saved to the setup. Save the gift to apply changes.';rows();
    }catch(err){notice.textContent=err.message;control.disabled=false;}
    finally{if(!--reading)saveButton().disabled=false;}
  }
  async function savePendingCandleMusic(){
    if(!pendingCandleMusicFile)return;
    const control=document.querySelector('#save-candle-music'),selectedFile=pendingCandleMusicFile,previewUrl=pendingCandleMusicUrl;
    control.disabled=true;reading++;saveButton().disabled=true;
    try{
      if(selectedFile.size>maxMusicSize)throw Error('Music must be under 20 MB.');
      gift.candleMusic={...await uploadMedia(selectedFile,'candle-music'),caption:''};
      if(candleMusicPreviewUrl?.startsWith('blob:'))URL.revokeObjectURL(candleMusicPreviewUrl);
      candleMusicPreviewUrl=previewUrl;pendingCandleMusicFile=null;pendingCandleMusicUrl=null;
      notice.textContent='Candle music saved to the setup. Save the gift to apply changes.';candleMusicRows();
    }catch(err){notice.textContent=err.message;control.disabled=false;}
    finally{if(!--reading)saveButton().disabled=false;}
  }
  document.querySelector('#music').onchange=async e=>{
    const picked=e.target.files[0];e.target.value='';
    if(!picked)return;
    if(picked.size>maxMusicSize){notice.textContent='Music must be under 20 MB.';return;}
    if(pendingMusicUrl)URL.revokeObjectURL(pendingMusicUrl);
    pendingMusicFile=picked;pendingMusicUrl=URL.createObjectURL(picked);
    notice.textContent='Preview the selected music, then save it to the gift.';rows();
  };
  document.querySelector('#candle-music').onchange=e=>{
    const picked=e.target.files[0];e.target.value='';
    if(!picked)return;
    if(picked.size>maxMusicSize){notice.textContent='Music must be under 20 MB.';return;}
    if(pendingCandleMusicUrl)URL.revokeObjectURL(pendingCandleMusicUrl);
    pendingCandleMusicFile=picked;pendingCandleMusicUrl=URL.createObjectURL(picked);
    notice.textContent='Preview the selected candle music, then save it.';candleMusicRows();
  };
  renderPhotoSlots();rows();candleMusicRows();lockFixedFields();
  form.onsubmit=async e=>{
    e.preventDefault();if(reading)return;
    if(pendingMusicFile||pendingCandleMusicFile){const control=document.querySelector(pendingMusicFile?'#save-music':'#save-candle-music');notice.textContent='Preview and save the selected music before saving the gift.';control.focus();return;}
    saveButton().disabled=true;
    const fields=Object.fromEntries([...new FormData(form)].filter(([,v])=>typeof v==='string'));
    try{
      const data={...gift,...fields,cover:photoSlots[0],gallery:photoSlots.slice(1)};
      if(JSON.stringify(data).length>119_500_000)throw Error('Total uploads are too large. Use smaller photos or audio.');
      await request('/api/setup',data);
      const saved=await request('/api/setup');gift=saved.gift;
      if(musicPreviewUrl?.startsWith('blob:'))URL.revokeObjectURL(musicPreviewUrl);
      musicPreviewUrl=gift.music?.url||gift.music?.data||null;
      if(candleMusicPreviewUrl?.startsWith('blob:'))URL.revokeObjectURL(candleMusicPreviewUrl);
      candleMusicPreviewUrl=gift.candleMusic?.url||gift.candleMusic?.data||null;
      photoSlots.forEach(item=>{if(item?.previewUrl)URL.revokeObjectURL(item.previewUrl);});
      photoSlots=[gift.cover,...gift.gallery].slice(0,6);
      while(photoSlots.length<6)photoSlots.push(null);
      renderPhotoSlots();rows();candleMusicRows();lockFixedFields();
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
