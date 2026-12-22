import { z } from 'zod';
import { canonicalBottleSize } from '../../../shared/bottle-sizes';

/** #1003: a bottle size as written to the database: the list's spelling when it knows it. */
export const bottleSizeText = z.string().max(50).transform(canonicalBottleSize);
