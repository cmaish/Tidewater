import type { TableDef } from '../table';
import { MILL_STEPS } from './millSteps';
import { WEAVERS_FLUME } from './weaversFlume';
import { HAY_MEADOW } from './hayMeadow';
import { PAPER_MILL } from './paperMill';
import { SNAIL_GARDEN } from './snailGarden';
import { ROCKING_WEIR } from './rockingWeir';
import { TIDE_MILL } from './tideMill';
import { BREWERY_YARDS } from './breweryYards';
import { PRINTERS_STAIRS } from './printersStairs';
import { HARBOUR_LIGHTS } from './harbourLights';

/** The tilt tables, in the order they are played. */
export const TABLES: TableDef[] = [MILL_STEPS, WEAVERS_FLUME, HAY_MEADOW, PAPER_MILL, SNAIL_GARDEN, ROCKING_WEIR, TIDE_MILL, BREWERY_YARDS, PRINTERS_STAIRS, HARBOUR_LIGHTS];
