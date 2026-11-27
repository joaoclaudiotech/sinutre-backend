
import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import {
  getHealthData,
  saveHealthData,
} from '../controllers/healthData.controller';

export const healthDataRoutes = Router();

healthDataRoutes.get('/', requireAuth, getHealthData);
healthDataRoutes.put('/', requireAuth, saveHealthData);
