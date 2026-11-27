
import { Request, Response } from 'express';
import { prisma } from '../prisma';

export async function getStats(req: Request, res: Response) {
  const userId = req.userId!;

  // Define o intervalo dos últimos 7 dias
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 6);
  startDate.setHours(0, 0, 0, 0);

  const [weightLog, healthData, meals, weightLogs] =
    await Promise.all([
      prisma.weightLog.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),

      prisma.healthData.findFirst({
        where: { userId, isActive: true },
        orderBy: { createdAt: 'desc' },
      }),

      prisma.meal.findMany({
        where: {
          userId,
          eatTime: {
            gte: startDate,
            lte: today,
          },
        },
        include: {
          foods: true,
        },
      }),

      prisma.weightLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

  const height = weightLog?.height ?? null;
  const weight = weightLog?.weight ?? null;

  const bmi =
    height && weight
      ? Number((weight / (height * height)).toFixed(1))
      : null;

  // Cria os 7 dias, inclusive os dias sem refeições
  const dailyCalories = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + index);

    const dateKey = date.toLocaleDateString('en-CA');

    const dayMeals = meals.filter((meal) => {
      const mealDate = new Date(meal.eatTime);
      return mealDate.toLocaleDateString('en-CA') === dateKey;
    });

    const calories = dayMeals.reduce(
      (total, meal) =>
        total +
        meal.foods.reduce(
          (mealTotal, food) => mealTotal + food.calories,
          0,
        ),
      0,
    );

    return {
      date: dateKey,
      calories: Math.round(calories),
    };
  });

  const totalCalories = dailyCalories.reduce(
    (total, day) => total + day.calories,
    0,
  );

  const averageCalories = Math.round(totalCalories / 7);

  return res.json({
    bmi,
    height,
    weight,
    targetDietDaily: healthData?.targetDietDaily ?? null,
    averageCalories,
    dailyCalories,
    weightHistory: weightLogs.map((log) => ({
      weight: log.weight,
      date: log.createdAt,
    })),
  });
}
