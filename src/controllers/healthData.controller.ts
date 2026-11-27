
import { Request, Response } from 'express';
import { prisma } from '../prisma';
import { LEVEL_CHOICES } from '../constants/enums';

export async function getHealthData(req: Request, res: Response) {
  const userId = req.userId!;

  const [weightLog, healthData] = await Promise.all([
    prisma.weightLog.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.healthData.findFirst({
      where: { userId, isActive: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return res.json({
    height: weightLog?.height ?? null,
    weight: weightLog?.weight ?? null,
    targetDietDaily: healthData?.targetDietDaily ?? null,
    levelActivity: healthData?.levelActivity ?? null,
  });
}

export async function saveHealthData(req: Request, res: Response) {
  const userId = req.userId!;
  const { height, weight, targetDietDaily, levelActivity } = req.body;

  const parsedHeight = Number(height);
  const parsedWeight = Number(weight);
  const parsedTarget = Number(targetDietDaily);

  if (
    height === '' || height === null || height === undefined ||
    !Number.isFinite(parsedHeight) || parsedHeight < 0.5 || parsedHeight > 2.5
  ) {
    return res.status(400).json({
      error: 'A altura deve estar entre 0,5 e 2,5 metros.',
    });
  }

  if (
    weight === '' || weight === null || weight === undefined ||
    !Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 500
  ) {
    return res.status(400).json({
      error: 'O peso deve ser maior que zero e não ultrapassar 500 kg.',
    });
  }

  if (
    targetDietDaily === '' || targetDietDaily === null ||
    targetDietDaily === undefined ||
    !Number.isInteger(parsedTarget) || parsedTarget <= 0
  ) {
    return res.status(400).json({
      error: 'A meta diária deve ser um número inteiro maior que zero.',
    });
  }

  if (!LEVEL_CHOICES.includes(levelActivity)) {
    return res.status(400).json({
      error: 'Nível de atividade inválido.',
    });
  }

  await prisma.$transaction(async (tx) => {
    await tx.healthData.updateMany({
      where: { userId, isActive: true },
      data: {
        isActive: false,
        closedAt: new Date(),
      },
    });

    await tx.healthData.create({
      data: {
        targetDietDaily: parsedTarget,
        levelActivity,
        userId,
      },
    });

    await tx.weightLog.create({
      data: {
        height: parsedHeight,
        weight: parsedWeight,
        userId,
      },
    });
  });

  return res.status(200).json({
    message: 'Dados complementares salvos com sucesso.',
  });
}
