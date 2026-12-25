/** Atalhos para mexer nos elementos da página. */

/** Acha um elemento pelo `id`. */
export const byId = (id) => document.getElementById(id);

/** Mostra ou esconde um elemento. */
export const setShown = (element, isShown) => element.classList.toggle('hide', !isShown);
