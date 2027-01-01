// What Kala Bala, the strength of time, needs to know about a moment at a place (pure function): how far it is from midnight by the sun, and
// which planets rule that hour, day, third of the day or night, month and year. A day starts at sunrise.
import { norm360 } from '../zodiac.js';

const RAD = Math.PI / 180;
const OBLIQUITY = 23.44;
const SUNRISE = -0.833; // the sun's height when its upper edge appears
const DAY = 86400000;
const HOURS = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon']; // the order of the hours
const WEEKDAYS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
const THIRDS = { day: ['Mercury', 'Sun', 'Saturn'], night: ['Moon', 'Venus', 'Mars'] };
const AHARGANA_1970 = 714404148750; // days since the creation in both books' count (their births: 29 April 1853 and 16 October 1918)

const rightAscension = lon => norm360(Math.atan2(Math.sin(lon * RAD) * Math.cos(OBLIQUITY * RAD), Math.cos(lon * RAD)) / RAD);

// Years of 360 and months of 30 days; each starts 3 or 2 weekdays after the one before.
const starts = (day, length) => WEEKDAYS[(Math.floor((AHARGANA_1970 + day) / length) * (length % 7)) % 7];

// Half the time the sun is up, in degrees (15° = an hour); null when it doesn't rise or set that day.
function halfDay(sun, lat) {
    const height = Math.sin(OBLIQUITY * RAD) * Math.sin(sun * RAD); // sine of the sun's declination
    const cos = (Math.sin(SUNRISE * RAD) - Math.sin(lat * RAD) * height) / (Math.cos(lat * RAD) * Math.sqrt(1 - height * height));
    return Math.abs(cos) < 1 ? Math.acos(cos) / RAD : null;
}

// sun, mc: tropical longitudes → { fromMidnight: 0–180°, lords: { third, hour, day, month, year } or null without a sunrise }
export function dayClock({ sun, mc, utc, lat, lon }) {
    const fromNoon = norm360(rightAscension(mc) - rightAscension(sun)); // degrees since the sun stood highest
    const fromMidnight = Math.abs(180 - fromNoon);
    const half = halfDay(sun, lat);
    if (half === null) return { fromMidnight, lords: null };
    const since = norm360(fromNoon + half); // since sunrise
    const light = 2 * half;
    const third =
        since < light ? THIRDS.day[Math.floor((3 * since) / light)] : THIRDS.night[Math.floor((3 * (since - light)) / (360 - light))];
    const day = Math.floor(utc / DAY + (lon - since) / 360); // the date of that sunrise at the place, in days since 1970 (a Thursday)
    const weekday = WEEKDAYS[(((day + 4) % 7) + 7) % 7];
    return {
        fromMidnight,
        lords: {
            third,
            hour: HOURS[(HOURS.indexOf(weekday) + Math.floor(since / 15)) % 7],
            day: weekday,
            month: starts(day, 30),
            year: starts(day, 360),
        },
    };
}
