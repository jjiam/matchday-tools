// The home team of the match a head-to-head page is about: a house after its name, the same in every part of the page. It is drawn
// by its style, so the name's text stays as it is.
export const HOME_CLASS = 'fd-home-team';

export const HOME_TEAM_CSS = `
.${HOME_CLASS}::after { content: '⌂'; margin-left: 4px; font-weight: normal; }
`;

// For an element's class: the house for the home team, '' for the other or when it isn't known.
export const homeClass = isHome => (isHome ? HOME_CLASS : '');
