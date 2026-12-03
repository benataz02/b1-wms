import fixtures from '../demo/fixtures.json';
import { createDemoApi, type Fixtures } from './demo';
import { createLiveApi } from './live';

export const api = import.meta.env.VITE_MODE === 'live' ? createLiveApi() : createDemoApi(fixtures as Fixtures);
