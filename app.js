/* app.js - HydroWise advanced client logic
   - Calculator & breakdown
   - Save / load sessions (localStorage)
   - Charts (preview + analysis)
   - Report generation + QR + download
   - Mock auth/profile (localStorage)
   - Theme persistence
   - Notifications / toasts
   - Import/Export JSON
   - Tips, quiz, leak check, challenge
*/

/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);

function notify(msg, type='info', duration=2800){
  const t = $('toast');
  t.className = 'toast ' + (type==='success' ? 'success' : type==='warn' ? 'warn' : 'info');
  t.textContent = msg;
  t.style.display = 'block';
  t.style.opacity = '1';
  setTimeout(()=> t.style.opacity = '0', duration - 300);
  setTimeout(()=> t.style.display = 'none', duration);
}

/* ---------- THEME (persist) ---------- */
const themeToggle = $('themeToggle');
if (localStorage.getItem('hydrowise_theme') === 'dark') document.documentElement.classList.add('dark');
themeToggle && themeToggle.addEventListener('click', ()=>{
  document.documentElement.classList.toggle('dark');
  const isDark = document.documentElement.classList.contains('dark');
  localStorage.setItem('hydrowise_theme', isDark ? 'dark' : 'light');
  themeToggle.setAttribute('aria-pressed', isDark);
  notify('Theme toggled', 'info', 1200);
});

/* ---------- PRE-LOGIN FLOW ---------- */
const preLogin = $('preLogin'), mainApp = $('mainApp'), preLoginBtn = $('preLoginBtn'), preSignupBtn = $('preSignupBtn'),
      pre_email = $('pre_email'), pre_pass = $('pre_pass'), preMessage = $('preMessage');

function loadUser(){ try { return JSON.parse(localStorage.getItem('hydrowise_user')||'null'); } catch(e){return null}}
function saveUser(user){ localStorage.setItem('hydrowise_user', JSON.stringify(user)); }

function isAuthenticated(){
  // simple session flag
  return sessionStorage.getItem('hydrowise_logged_in') === 'true';
}

function setAuthenticated(user){
  sessionStorage.setItem('hydrowise_logged_in', 'true');
  sessionStorage.setItem('hydrowise_user', JSON.stringify(user));
}

function clearAuth(){
  sessionStorage.removeItem('hydrowise_logged_in');
  sessionStorage.removeItem('hydrowise_user');
}

/* show pre-login overlay if not authenticated */
function updateAuthUI(){
  if (isAuthenticated()){
    preLogin.style.display = 'none';
    mainApp.style.display = '';
    mainApp.setAttribute('aria-hidden','false');
    initAfterLogin();
  } else {
    preLogin.style.display = 'flex';
    mainApp.style.display = 'none';
    mainApp.setAttribute('aria-hidden','true');
  }
}
updateAuthUI();

/* pre-login buttons */
preLoginBtn && preLoginBtn.addEventListener('click', ()=>{
  const email = pre_email.value.trim(), pass = pre_pass.value.trim();
  if (!email || !pass){ preMessage.innerText = 'Enter credentials'; return; }

  const saved = loadUser();
  if ((saved && saved.email === email && saved.pass === pass) || (email==='user@example.com' && pass==='password')){
    const user = saved || {name: email.split('@')[0], email, pass};
    setAuthenticated(user);
    preMessage.style.color = 'lightgreen';
    preMessage.innerText = 'Signed in ✓';
    setTimeout(()=> { updateAuthUI(); notify('Welcome back', 'success'); }, 550);
  } else {
    preMessage.style.color = '#ffb4b4';
    preMessage.innerText = 'Invalid credentials';
  }
});

/* quick sign-up from pre-login */
preSignupBtn && preSignupBtn.addEventListener('click', ()=>{
  // open a minimal signup (reuse modal signup UI)
  // show modal signup
  showModal('signup');
});

/* ---------- TABS ---------- */
document.querySelectorAll('.tab').forEach(t=>{
  t.addEventListener('click', ()=>{
    document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p=>p.style.display = 'none');
    t.classList.add('active');
    const id = t.dataset.tab;
    const panel = document.getElementById(id);
    if (panel) panel.style.display = '';
    if (id === 'analysis') buildAnalysisChart();
    if (id === 'reports') refreshSessionsList();
    if (id === 'profileTab') refreshProfileSummary();
  });
});

/* ---------- Slider labels ---------- */
window.updateSliderLabel = (sliderId,labelId) => {
  const s = $(sliderId), l = $(labelId); if (!s||!l) return;
  l.textContent = s.value + (sliderId.includes('shower') ? ' min' : '');
};
['shower-time','toilet-flushes','dishwasher-uses','laundry-loads'].forEach(id=>{
  const label = id==='shower-time' ? 'shower-label' : id==='toilet-flushes' ? 'toilet-label' : id==='dishwasher-uses' ? 'dishwasher-label' : 'laundry-label';
  updateSliderLabel(id,label);
});

/* ---------- Charting ---------- */
let usageChart = null, analysisChart = null;

function initMainChart(){
  const ctx = $('usageChart') && $('usageChart').getContext('2d');
  if (!ctx) return;
  const history = JSON.parse(localStorage.getItem('hydrowise_history')||'[]');
  const labels = history.map((s,i)=>`S${i+1}`);
  const data = history.map(s=>s.total || 0);
  const avg = history.map(s=>s.nationalAvg || 300);
  usageChart = new Chart(ctx, {
    type:'line',
    data:{
      labels,
      datasets:[
        {label:'Your usage (L/day)', data, borderColor:getComputedStyle(document.documentElement).getPropertyValue('--accent1')||'#0ea5a4', backgroundColor:'rgba(14,165,164,0.08)', fill:true, tension:0.25},
        {label:'National avg', data:avg, borderColor:getComputedStyle(document.documentElement).getPropertyValue('--accent2')||'#2bb7f2', borderDash:[6,4], fill:false, tension:0.25}
      ]
    },
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'top'}}}
  });
}
initMainChart();

function updateMainChartPreview(total,nationalAvg=300){
  if (!usageChart) return;
  const label = 'Preview';
  if (usageChart.data.labels.slice(-1)[0]===label){
    usageChart.data.datasets[0].data[usageChart.data.datasets[0].data.length-1] = total;
    usageChart.data.datasets[1].data[usageChart.data.datasets[1].data.length-1] = nationalAvg;
  } else {
    usageChart.data.labels.push(label);
    usageChart.data.datasets.forEach(ds=>{
      ds.data.push(ds.label.includes('usage')? total : nationalAvg);
    });
    while (usageChart.data.labels.length>12){
      usageChart.data.labels.shift();
      usageChart.data.datasets.forEach(ds=>ds.data.shift());
    }
  }
  usageChart.update();
}

/* ---------- Analysis chart ---------- */
function buildAnalysisChart(){
  if (!$('analysisChart')) return;
  if (analysisChart) analysisChart.destroy();
  const ctx = $('analysisChart').getContext('2d');
  const history = JSON.parse(localStorage.getItem('hydrowise_history')||'[]');
  const labels = history.map((s,i)=>`S${i+1}`);
  const data = history.map(s=>s.total || 0);
  analysisChart = new Chart(ctx, {
    type:'bar',
    data:{labels,datasets:[{label:'Saved sessions (L/day)', data, backgroundColor:'rgba(14,165,164,0.6)'}]},
    options:{responsive:true,maintainAspectRatio:false}
  });
  const avg = data.length ? Math.round(data.reduce((a,b)=>a+b,0)/data.length) : 0;
  $('analysisStats').innerHTML = `<p class="small-muted"><b>Avg saved usage:</b> ${avg} L/day • <b>Sessions:</b> ${data.length}</p>`;
}

/* ---------- Core calculation ---------- */
window.calculateWaterFootprint = function(){
  const householdSize = parseInt($('household-size').value)||1;
  const location = $('location').value;
  const showerTime = parseInt($('shower-time').value)||0;
  const toiletFlushes = parseInt($('toilet-flushes').value)||0;
  const dishwasherUses = parseInt($('dishwasher-uses').value)||0;
  const laundryLoads = parseInt($('laundry-loads').value)||0;
  const dietType = $('diet-type').value;
  const gardenWatering = $('garden-watering').value;

  // baseline calculations
  let dailyUsage = 0;
  dailyUsage += showerTime * 40 * householdSize;        // 40 L/min assumed
  dailyUsage += toiletFlushes * 6 * householdSize;      // 6 L/flush
  dailyUsage += (dishwasherUses * 15) / 7;              // weekly -> daily
  dailyUsage += (laundryLoads * 50) / 7;                // weekly -> daily

  const dietMultipliers = {omnivore:2400, vegetarian:1800, vegan:1200, pescatarian:1600};
  dailyUsage += dietMultipliers[dietType] || 0;

  const gardenUsage = {none:0, small:50, medium:150, large:300};
  dailyUsage += gardenUsage[gardenWatering] || 0;

  const locationMultipliers = {urban:1.0, suburban:1.2, rural:1.4};
  dailyUsage *= (locationMultipliers[location] || 1);

  const breakdown = {
    shower: showerTime * 40 * householdSize,
    toilet: toiletFlushes * 6 * householdSize,
    kitchen: (dishwasherUses * 15) / 7 + 100,
    laundry: (laundryLoads * 50) / 7,
    diet: dietMultipliers[dietType] || 0,
    garden: gardenUsage[gardenWatering] || 0
  };

  displayResults(dailyUsage, breakdown);
  updatePersonalTips(breakdown);
  updateMainChartPreview(Math.round(dailyUsage), parseInt($('nationalAverage').value)||300);
};

/* ---------- Display results ---------- */
function displayResults(totalUsage,breakdown){
  const container = $('results-container');
  const nationalAverage = parseInt($('nationalAverage').value) || 300;
  const percentageVsAverage = ((totalUsage - nationalAverage) / nationalAverage * 100).toFixed(1);

  container.innerHTML = `
    <div style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap">
      <div>
        <div class="result-number">${Math.round(totalUsage).toLocaleString()}L</div>
        <div class="small-muted">${percentageVsAverage > 0 ? '↑ '+percentageVsAverage+'% above national avg' : '↓ '+Math.abs(percentageVsAverage)+'% below national avg'}</div>
      </div>
      <div style="min-width:160px;text-align:center">
        <button class="btn" onclick="generateShareUrl(${Math.round(totalUsage)})">Share</button>
      </div>
    </div>
    <div class="breakdown" aria-live="polite">
      <div class="breakdown-item">🚿 Hygiene <div style="font-weight:700">${Math.round(breakdown.shower + breakdown.toilet)}L</div></div>
      <div class="breakdown-item">🍽️ Kitchen <div style="font-weight:700">${Math.round(breakdown.kitchen)}L</div></div>
      <div class="breakdown-item">👕 Laundry <div style="font-weight:700">${Math.round(breakdown.laundry)}L</div></div>
      <div class="breakdown-item">🥗 Food <div style="font-weight:700">${Math.round(breakdown.diet)}L</div></div>
      ${breakdown.garden>0?`<div class="breakdown-item">🌱 Garden <div style="font-weight:700">${Math.round(breakdown.garden)}L</div></div>`:""}
    </div>
    <div style="margin-top:10px">
      <h4 style="margin:6px 0">💡 Personalized Recommendations:</h4>
      <ul class="small-muted">
        ${breakdown.shower > 600 ? '<li>• Consider reducing shower time by 2–3 minutes</li>' : ''}
        ${breakdown.diet > 2000 ? '<li>• Try 1–2 vegetarian meals per week to reduce water footprint</li>' : ''}
        ${breakdown.laundry > 50 ? '<li>• Wait for full loads before running the washing machine</li>' : ''}
        ${breakdown.garden > 200 ? '<li>• Consider drip irrigation or rainwater collection for garden</li>' : ''}
      </ul>
    </div>
  `;
  notify('Water footprint calculated', 'success');
}

/* ---------- Tips / Quiz / Feedback / Leaks ---------- */
const tips = [
  "Turn off taps while brushing teeth.",
  "Use leftover RO water for plants.",
  "Fix leaking taps immediately.",
  "Run washing machines only on full loads.",
  "Harvest rainwater during monsoon season."
];
window.showTip = ()=> { $('dailyTip').innerText = tips[Math.floor(Math.random()*tips.length)]; $('tipDisplay').innerText = $('dailyTip').innerText; };

window.householdEstimate = function(){
  const members = parseInt($('members').value);
  if (isNaN(members) || members<=0){ $('householdResult').innerText="Enter a valid number of members."; return; }
  const avg = members*150; $('householdResult').innerText=`Estimated household usage: ${avg} liters/day.`;
};

window.trackSource = function(){ $('sourceResult').innerText = `You primarily use ${$('waterSource').value} as your water source.`; };

window.compareUsageLevel = function(){
  const usage = parseFloat($('compareUsage').value);
  if (isNaN(usage)){ $('compareResult').innerText = "Enter valid usage."; return; }
  const ideal = 250;
  $('compareResult').innerText = usage<ideal ? "You are below the ideal range! Good job!" : (usage===ideal ? "Perfect usage!" : "You are above ideal usage! Try conserving more.");
};

window.calculateMonthlyUsage = function(){
  const bill = parseFloat($('billAmount').value);
  if (isNaN(bill) || bill<=0){ $('monthlyResult').innerText="Enter valid amount."; return; }
  // crude conversion example: ₹ per KL assumed => 10 per KL (example)
  const estimate = (bill/10).toFixed(2);
  $('monthlyResult').innerText = `Estimated monthly usage: ${estimate} KL (1000L).`;
};

window.checkLeaks = function(){ $('leakResult').innerText = "Tip: If your water meter moves while all taps are closed, you may have a leak!"; };

window.quizAnswer = function(answer){
  const correct = "Bathing";
  if (answer===correct) { $('quizResult').innerText = "✅ Correct! Bathing uses the most water."; $('quizResult2').innerText = $('quizResult').innerText; }
  else { $('quizResult').innerText = "❌ Incorrect! It’s actually bathing."; $('quizResult2').innerText = $('quizResult').innerText; }
};

window.submitFeedback = function(){
  const fb = $('feedback').value.trim();
  if (!fb){ $('feedbackResult').innerText = "Please enter feedback."; return; }
  // store feedback in localStorage (simple)
  const feedbackList = JSON.parse(localStorage.getItem('hydrowise_feedback') || '[]');
  feedbackList.push({text:fb, date:new Date().toISOString()});
  localStorage.setItem('hydrowise_feedback', JSON.stringify(feedbackList));
  $('feedbackResult').innerText = "Thank you for your feedback!";
  $('feedback').value = "";
  notify('Feedback submitted', 'success');
};

/* ---------- 7-Day challenge (simple) ---------- */
window.startChallenge = function(){
  const startDate = new Date().toISOString();
  localStorage.setItem('hydrowise_challenge', JSON.stringify({start:startDate, progress:[]}));
  $('challengeStatus').innerText = "Challenge started! Track daily reductions for 7 days.";
  $('challengeStatus2').innerText = $('challengeStatus').innerText;
  notify('7-day challenge started', 'info');
};

/* ---------- Report & QR ---------- */
let reportData = "";
window.generateReport = function(){
  const user = parseFloat($('userConsumption').value);
  const national = parseFloat($('nationalAverage').value);
  if (isNaN(user) || isNaN(national)){ alert("Please enter valid numbers!"); return; }
  const percentAbove = ((user - national)/national*100).toFixed(2);
  reportData = `Water Footprint Report
--------------------------
Your Consumption: ${user} L/day
National Average: ${national} L/day
You are ${percentAbove}% above the national average.

Suggestions:
- Reduce shower time.
- Reuse water where possible.
- Fix leaks and maintain appliances.
- Consider diet adjustments to reduce embedded water.`;

  $('report').innerText = reportData;

  // generate QR code (clear previous)
  const qDiv = $('qrcode');
  qDiv.innerHTML = "";
  // Use QRCode.js — generate text that can be opened or scanned
  new QRCode(qDiv, {
    text: reportData,
    width: 160,
    height: 160,
    colorDark : "#000000",
    colorLight : "#ffffff",
    correctLevel : QRCode.CorrectLevel.M
  });

  notify('Report generated & QR created', 'success');
};

window.downloadReport = function(){
  if (!reportData){ alert("Generate report first!"); return; }
  const blob = new Blob([reportData], {type:"text/plain;charset=utf-8"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "WaterFootprintReport.txt";
  document.body.appendChild(a);
  a.click();
  a.remove();
  notify('Report downloaded', 'success');
};

/* ---------- Sessions storage & history ---------- */
window.saveSession = function(){
  const snapshot = {
    date: new Date().toISOString(),
    householdSize: parseInt($('household-size').value)||1,
    showerTime: parseInt($('shower-time').value)||0,
    toiletFlushes: parseInt($('toilet-flushes').value)||0,
    dishwasherUses: parseInt($('dishwasher-uses').value)||0,
    laundryLoads: parseInt($('laundry-loads').value)||0,
    dietType: $('diet-type').value,
    gardenWatering: $('garden-watering').value,
    nationalAvg: parseInt($('nationalAverage').value)||300
  };

  const breakdown = {
    shower: snapshot.showerTime * 40 * snapshot.householdSize,
    toilet: snapshot.toiletFlushes * 6 * snapshot.householdSize
  };
  let total = breakdown.shower + breakdown.toilet;
  total += (snapshot.dishwasherUses * 15)/7;
  total += (snapshot.laundryLoads * 50)/7;
  const dietMap = {omnivore:2400,vegetarian:1800,vegan:1200,pescatarian:1600};
  total += dietMap[snapshot.dietType] || 0;
  const gardenUsage = {none:0, small:50, medium:150, large:300};
  total += gardenUsage[snapshot.gardenWatering] || 0;
  const locMul = {urban:1,suburban:1.2,rural:1.4};
  total *= locMul[$('location').value] || 1;
  snapshot.total = Math.round(total);

  const history = JSON.parse(localStorage.getItem('hydrowise_history')||'[]');
  history.push(snapshot);
  localStorage.setItem('hydrowise_history', JSON.stringify(history));
  notify('Session saved locally', 'success');
  updateMainChartWithHistory(history);
};

function updateMainChartWithHistory(history){
  if (!usageChart) initMainChart();
  if (!usageChart) return;
  usageChart.data.labels = history.map((s,i)=>`S${i+1}`);
  usageChart.data.datasets[0].data = history.map(s=>s.total||0);
  usageChart.data.datasets[1].data = history.map(s=>s.nationalAvg||300);
  usageChart.update();
}

window.loadLastSession = function(){
  const history = JSON.parse(localStorage.getItem('hydrowise_history')||'[]');
  if (!history.length) { notify('No saved sessions', 'warn'); return; }
  const last = history[history.length-1];
  $('household-size').value = last.householdSize || 4;
  $('shower-time').value = last.showerTime || 10;
  $('toilet-flushes').value = last.toiletFlushes || 6;
  $('dishwasher-uses').value = last.dishwasherUses || 4;
  $('laundry-loads').value = last.laundryLoads || 3;
  $('diet-type').value = last.dietType || 'omnivore';
  $('garden-watering').value = last.gardenWatering || 'none';
  $('nationalAverage').value = last.nationalAvg || 300;
  ['shower-time','toilet-flushes','dishwasher-uses','laundry-loads'].forEach(id=>{
    const label = id==='shower-time' ? 'shower-label' : id==='toilet-flushes' ? 'toilet-label' : id==='dishwasher-uses' ? 'dishwasher-label' : 'laundry-label';
    window.updateSliderLabel(id,label);
  });
  notify('Loaded last saved session', 'success');
};

window.exportData = function(){
  const data = localStorage.getItem('hydrowise_history') || '[]';
  const blob = new Blob([data], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hydrowise_history.json'; a.click();
};

window.importData = function(){
  const txt = prompt('Paste your JSON history here:');
  if (!txt) return;
  try {
    const parsed = JSON.parse(txt);
    if (!Array.isArray(parsed)) throw new Error('Invalid format');
    localStorage.setItem('hydrowise_history', JSON.stringify(parsed));
    updateMainChartWithHistory(parsed);
    notify('Imported history successfully', 'success');
  } catch(e){ alert('Invalid JSON'); }
};

window.clearAll = function(){
  if (!confirm('Clear all saved HydroWise data?')) return;
  localStorage.removeItem('hydrowise_history');
  updateMainChartWithHistory([]);
  notify('All data cleared', 'info');
};

function refreshSessionsList(){
  const history = JSON.parse(localStorage.getItem('hydrowise_history')||'[]');
  $('sessionsList').textContent = history.length ? history.map(h=>`${h.date.split('T')[0]} — ${h.total} L/day`).join('\n') : 'No saved sessions';
}

/* ---------- Profile & mock auth (modal) ---------- */
function clearUser(){ localStorage.removeItem('hydrowise_user'); }

function updateNavForUser(){
  const user = loadUser();
  if (user && user.email){
    $('openLoginBtn').style.display = 'none';
  } else {
    $('openLoginBtn').style.display = '';
  }
}
updateNavForUser();

// modal controls
const modalBackdrop = $('modalBackdrop'), openLoginBtn = $('openLoginBtn'), closeModalBtn = $('closeModal'),
      loginSubmit = $('loginSubmit'), openSignup = $('openSignup'), signupSubmit = $('signupSubmit'),
      openLogin = $('openLogin');

function showModal(mode='login'){
  modalBackdrop.style.display = 'flex';
  modalBackdrop.setAttribute('aria-hidden','false');
  if (mode==='login'){ $('modalTitle').innerText='Login'; $('loginBox').style.display=''; $('signupBox').style.display='none'; }
  else { $('modalTitle').innerText='Create account'; $('loginBox').style.display='none'; $('signupBox').style.display=''; }
}
function closeModal(){ modalBackdrop.style.display = 'none'; modalBackdrop.setAttribute('aria-hidden','true'); }
openLoginBtn && openLoginBtn.addEventListener('click', ()=> showModal('login'));
closeModalBtn && closeModalBtn.addEventListener('click', closeModal);
openSignup && openSignup.addEventListener('click', ()=> showModal('signup'));
openLogin && openLogin.addEventListener('click', ()=> showModal('login'));

signupSubmit && signupSubmit.addEventListener('click', ()=>{
  const name = $('signupName').value.trim(), email = $('signupEmail').value.trim(), pass = $('signupPassword').value.trim();
  if (!name || !email || !pass) { alert('Fill all fields'); return; }
  saveUser({name,email,pass});
  setAuthenticated({name,email,pass});
  notify('Account created and logged in','success');
  updateNavForUser(); closeModal(); updateAuthUI();
});

loginSubmit && loginSubmit.addEventListener('click', ()=>{
  const email = $('loginEmail').value.trim(), pass = $('loginPassword').value.trim();
  const saved = loadUser();
  if ((saved && saved.email===email && saved.pass===pass) || (email==='user@example.com' && pass==='password')){
    const user = saved || {name: email.split('@')[0], email, pass};
    saveUser(user); setAuthenticated(user); notify('Login successful','success'); updateNavForUser(); closeModal(); updateAuthUI();
  } else alert('Invalid credentials!');
});

/* ---------- profile saves ---------- */
$('saveProfileBtn') && $('saveProfileBtn').addEventListener('click', ()=>{
  const name = $('profileInputName').value.trim(), email = $('profileInputEmail').value.trim();
  if (!email) return alert('Email required');
  const user = loadUser()||{};
  user.name = name; user.email = email; saveUser(user); updateNavForUser(); notify('Profile saved','success');
});
$('logoutBtn2') && $('logoutBtn2').addEventListener('click', ()=>{
  if (confirm('Logout?')) { clearUser(); clearAuth(); updateNavForUser(); updateAuthUI(); notify('Logged out','info'); }
});

function refreshProfileSummary(){
  const history = JSON.parse(localStorage.getItem('hydrowise_history')||'[]');
  if (!history.length) { $('profileSummary').textContent = 'No saved sessions yet.'; return; }
  const avg = Math.round(history.reduce((a,b)=>a+(b.total||0),0)/history.length);
  $('profileSummary').innerHTML = `<b>Sessions:</b> ${history.length}<br/><b>Avg usage:</b> ${avg} L/day`;
}

/* ---------- small helpers ---------- */
window.resetCalculator = function(){
  $('household-size').value = 4;
  $('shower-time').value = 10;
  $('toilet-flushes').value = 6;
  $('dishwasher-uses').value = 4;
  $('laundry-loads').value = 3;
  $('diet-type').value = 'omnivore';
  $('garden-watering').value = 'none';
  ['shower-time','toilet-flushes','dishwasher-uses','laundry-loads'].forEach(id=>{
    const label = id==='shower-time' ? 'shower-label' : id==='toilet-flushes' ? 'toilet-label' : id==='dishwasher-uses' ? 'dishwasher-label' : 'laundry-label';
    window.updateSliderLabel(id,label);
  });
  $('results-container').innerHTML = `<div style="text-align:center"><div style="font-size:2rem">💧</div><div class="small-muted">Fill out the form and click calculate to see your water footprint!</div></div>`;
};

/* UI bindings */
$('saveBtn') && $('saveBtn').addEventListener('click', ()=> saveSession());
$('clearBtn') && $('clearBtn').addEventListener('click', ()=> { if (confirm('Reset form values?')) { resetCalculator(); notify('Form reset','info'); } });

/* init small states */
if ($('dailyTip')) $('dailyTip').innerText = tips[0];
$('year').textContent = new Date().getFullYear();

/* keyboard accessibility for tabs */
document.querySelectorAll('.tab').forEach((tab,index,arr)=>{
  tab.addEventListener('keydown', e=>{
    if (e.key==='ArrowRight') arr[(index+1)%arr.length].focus();
    if (e.key==='ArrowLeft') arr[(index-1+arr.length)%arr.length].focus();
    if (e.key==='Enter') tab.click();
  });
});

/* share helper */
window.generateShareUrl = function(total){
  const txt = `My HydroWise footprint: ${total} L/day — built with HydroWise`;
  if (navigator.share){ navigator.share({title:'HydroWise',text:txt}); }
  else { prompt('Share text (copy):', txt); }
};

/* initial update */
updateMainChartWithHistory(JSON.parse(localStorage.getItem('hydrowise_history')||'[]'));

/* Called when user logged in / app shown */
function initAfterLogin(){
  // re-init charts and UI states that require visible canvas
  setTimeout(()=> {
    if (usageChart) usageChart.destroy();
    initMainChart();
    // refresh profile summary and nav
    updateNavForUser();
    refreshProfileSummary();
  }, 220);
}

/* Expose loadUser to other functions */
function loadUser(){ try { return JSON.parse(localStorage.getItem('hydrowise_user')||'null'); } catch(e){return null}}

