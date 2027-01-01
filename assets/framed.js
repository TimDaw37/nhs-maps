// When a map is shown inside the front page, hide its own list of maps and keep links working.
if(self!==top){
  const s=document.createElement('style');
  s.textContent='.maps{display:none!important}@media(min-width:901px){body{display:flex;flex-direction:column;height:100vh}main{flex:1 1 0;height:auto!important}}';
  document.head.append(s);
  addEventListener('click',e=>{
    const a=e.target.closest?.('a[href]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return;
    const m=a.href.match(/\/(ambulance|waiting-times|cancer-waits|gp-appointments|dentists|life-expectancy)\/(index\.html)?$/);
    if(m&&new URL(a.href).host===location.host){e.preventDefault();parent.location.hash=m[1]}else a.target='_top';
  },true);
}
