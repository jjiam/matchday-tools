// A chart as text for the omen scanner, which finds past games like it (pure function). No team names: the scanner needs none.
//   T60, Sripati
//   1  Venus, 5th (62%)      … a line for each row of the Table of Significators
export const forScanner = ({ label, system, rows }) =>
    [`${label}, ${system}`, ...rows.map(({ house, ruler }) => `${house}\t${ruler.text}`)].join('\n');
