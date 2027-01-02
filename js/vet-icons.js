/* Dibujos de la cuenta «Clínicas y Veterinarios» (02-01-2027, pedido de Ángelo): planos, sin
   bordes negros y con los colores de los íconos de la barra (js/nav-icons.js). Reemplazan
   emojis, que en Windows se ven con contorno negro. */
(function(){
  'use strict';
  function svg(body){return '<svg class="pmVIco" viewBox="0 0 48 48" aria-hidden="true" focusable="false">'+body+'</svg>'}
  var PAW=function(x,y,s,c){return '<g transform="translate('+x+' '+y+') scale('+s+')" fill="'+c+'"><ellipse cx="-5.6" cy="-1.2" rx="1.9" ry="2.6" transform="rotate(-24 -5.6 -1.2)"/><ellipse cx="-2" cy="-4.4" rx="2" ry="2.8"/><ellipse cx="2" cy="-4.4" rx="2" ry="2.8"/><ellipse cx="5.6" cy="-1.2" rx="1.9" ry="2.6" transform="rotate(24 5.6 -1.2)"/><path d="M0 0c2.6 0 5 2.6 5 4.9C5 6.6 3.7 7.2 2.4 7 1.5 6.8.8 6.6 0 6.6S-1.5 6.8-2.4 7C-3.7 7.2-5 6.6-5 4.9-5 2.6-2.6 0 0 0z"/></g>'};
  window.PMVetIcons={
    // Persona con delantal blanco, pijama celeste y fonendoscopio
    veterinario:svg('<defs><clipPath id="pmvi"><circle cx="24" cy="24" r="22"/></clipPath></defs><circle cx="24" cy="24" r="22" fill="#fdebdd"/><g clip-path="url(#pmvi)">'+
      '<path d="M6.5 48c.6-10 7-16.2 17.5-16.2S40.9 38 41.5 48z" fill="#fff"/><path d="M17.5 32.6 24 42.500l6.5-9.900c-2-.7-4.2-1-6.5-1s-4.5.3-6.5 1z" fill="#7fc0e4"/>'+
      '<path d="M20.4 27h7.200v5.200c0 2-1.6 3.5-3.6 3.500s-3.6-1.5-3.6-3.500z" fill="#dba97c"/></g>'+
      '<circle cx="24" cy="19.5" r="8.6" fill="#f0c49b"/><path d="M15 20.500c-1.2-8 3.2-12.3 9-12.3 6.2 0 10.3 4.3 9 12.3-.9-3.3-2.4-5.3-4.3-6.3-3.3 1.7-8.3 1.9-10.7.8-1.5 1.2-2.5 3-3 5.500z" fill="#6d4c41"/>'+
      '<path d="M15.8 33.400c-.6 3.6.7 6.3 3.2 7.900M32.2 33.400c.4 2.3.3 4-.2 5.6" fill="none" stroke="#6f7f8c" stroke-width="2.3" stroke-linecap="round"/><circle cx="31.5" cy="40.6" r="2.7" fill="#f2a35e"/>'),
    // Clínica con techo, cruz verde y puerta
    clinica:svg('<rect x="7" y="19" width="34" height="25" rx="2.5" fill="#fff"/><path d="M4.6 21.5 22.3 6.900a2.7 2.7 0 0 1 3.4 0l17.7 14.600c1.5 1.2.6 3.5-1.3 3.500H5.900c-1.9 0-2.8-2.3-1.3-3.500z" fill="#f2a35e"/>'+
      '<circle cx="24" cy="17.3" r="6.3" fill="#fff"/><path d="M22.3 13.200h3.400v2.400h2.400V19h-2.400v2.400h-3.400V19h-2.400v-3.400h2.400z" fill="#6f9062"/>'+
      '<rect x="19" y="30" width="10" height="14" rx="1.6" fill="#6d4c41"/><circle cx="26.6" cy="37.5" r="1" fill="#e8c39a"/>'+
      '<rect x="10.3" y="30" width="6" height="6.5" rx="1.2" fill="#bfe3f4"/><rect x="31.7" y="30" width="6" height="6.5" rx="1.2" fill="#bfe3f4"/><rect x="4" y="42.5" width="40" height="3" rx="1.5" fill="#8ab17d"/>'),
    // Maletín con huella, para «Clínicas y Veterinarios»
    ambos:svg('<path d="M17 14v-3.200C17 8.7 18.7 7 20.8 7h6.400C29.3 7 31 8.7 31 10.800V14" fill="none" stroke="#6d4c41" stroke-width="3.2"/><rect x="4" y="13" width="40" height="28" rx="5" fill="#f2a35e"/>'+
      '<path d="M4 18a5 5 0 0 1 5-5h30a5 5 0 0 1 5 5v5H4z" fill="#e58f48"/><circle cx="24" cy="27" r="10.5" fill="#fff"/>'+PAW(24,26.5,1.15,'#6f9062')),
    comprador:svg('<path d="M16.5 17v-4.500a7.5 7.5 0 0 1 15 0V17" fill="none" stroke="#6d4c41" stroke-width="3"/><path d="M8.8 15h30.400l2.6 25.200A4 4 0 0 1 37.8 44.500H10.200a4 4 0 0 1-4-4.300z" fill="#e76f51"/><path d="M8.8 15h30.400l.6 5.500H8.200z" fill="#cf5b3f"/>'+PAW(24,31,1.3,'#faf9f6')),
    vendedor:svg('<path d="M5 15.500h38V40a3.5 3.5 0 0 1-3.5 3.500h-31A3.5 3.5 0 0 1 5 40z" fill="#d9a66c"/><path d="M9.3 6.500h29.400L43 15.500H5z" fill="#b98252"/><path d="M19.5 6.500h9l1 9v9l-5.5-3-5.5 3v-9z" fill="#fdebdd"/><rect x="9.5" y="34" width="11" height="5" rx="1.3" fill="#faf9f6"/>')
  };
})();
