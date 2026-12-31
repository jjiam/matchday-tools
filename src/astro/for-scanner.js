// A chart as text for the omen scanner, which finds past games like it (pure function). No team names: the scanner needs none.
//   T60, Sripati
//   xG 2.10-0.80             … home and away, when it is known
//   1  Venus, 5th (62%)      … a line for each row of the Table of Significators
export const forScanner = ({ label, system, rows, xg }) =>
    [
        `${label}, ${system}`,
        ...(xg ? [`xG ${xg.home.toFixed(2)}-${xg.away.toFixed(2)}`] : []),
        ...rows.map(({ house, ruler }) => `${house}\t${ruler.text}`),
    ].join('\n');
