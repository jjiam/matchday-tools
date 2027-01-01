// How much the Sripati tables show: 'simple', or 'advanced' with Graha, Bhava and Strength. Remembered until you change it.
import { read, write } from '../infrastructure/storage/index.js';

export const detailShown = () => read('astroView').detail;
export const saveDetail = detail => write('astroView', { detail });
