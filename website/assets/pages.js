// Inner pages: mobile menu + WhatsApp click event (same event as the homepage).
(function(){
  var toggle=document.getElementById("menuToggle"),nav=document.getElementById("nav");
  if(toggle&&nav){toggle.addEventListener("click",function(){var open=nav.classList.toggle("open");toggle.setAttribute("aria-expanded",open?"true":"false");});}
  function trackEvent(name,params){try{(window.dataLayer=window.dataLayer||[]).push(Object.assign({event:name},params||{}));}catch(e){}}
  document.addEventListener("click",function(e){var link=e.target.closest&&e.target.closest('a[href*="wa.me/"]');if(!link)return;var s=link.closest("section[id],aside,header,footer");trackEvent("contact_whatsapp",{link_location:s?(s.id||s.tagName.toLowerCase()):"page",page_path:location.pathname});});
})();
