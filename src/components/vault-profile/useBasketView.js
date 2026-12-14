import { useState } from 'react';

import { VIEWS } from './indexBasket.constants';

const VIEW_STORAGE_KEY = 'l4va:index-basket-view';

const readView = () => {
  try {
    const v = window.localStorage.getItem(VIEW_STORAGE_KEY);
    return VIEWS.some(x => x.id === v) ? v : 'list';
  } catch {
    return 'list';
  }
};

/** The chosen basket view, remembered per browser. Falls back to List when storage is unavailable. */
export const useBasketView = () => {
  const [view, setViewState] = useState(readView);
  const setView = v => {
    setViewState(v);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, v);
    } catch {
      // Private mode or blocked storage: the choice just isn't remembered.
    }
  };
  return [view, setView];
};
