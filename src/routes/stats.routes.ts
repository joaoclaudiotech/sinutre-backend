
import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { getStats } from '../controllers/stats.controller';

export const statsRoutes = Router();

statsRoutes.get('/', requireAuth, getStats);
