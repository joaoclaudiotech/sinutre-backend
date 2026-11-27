
import { Request, Response } from 'express';
import { prisma } from '../prisma';

export async function meals(
  req: Request,
  res: Response,
) {
  const meals = await prisma.meal.findMany({
    where: {
      userId: req.userId,
    },
    include: {
      foods: {
        include: {
          food: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  const result = meals.map((meal) => {
    const totals = meal.foods.reduce(
      (acc, item) => {
        const factor = item.foodG / 100;

        acc.grams += item.foodG;
        acc.calories += item.food.caloriesPer100g * factor;
        acc.carbs += item.food.carbsPer100g * factor;
        acc.proteins += item.food.proteinPer100g * factor;
        acc.fats += item.food.fatPer100g * factor;

        return acc;
      },
      {
        grams: 0,
        calories: 0,
        carbs: 0,
        proteins: 0,
        fats: 0,
      },
    );

    return {
      id: meal.id,
      name: meal.description,
      type: meal.type,
      createdAt: meal.createdAt,
      eatTime: meal.eatTime,
      totals,
      items: meal.foods,
    };
  });

  return res.json(result);
}

export async function createMeal(
  req: Request,
  res: Response,
) {
  const userId = req.userId;

  const {
    type,
    eatTime,
    description,
    items,
  } = req.body;

  if (!userId) {
    return res.status(401).json({
      error: 'Usuário não autenticado.',
    });
  }

  const validTypes = [
    'breakfast',
    'lunch',
    'snack',
    'dinner',
  ];

  if (!validTypes.includes(type)) {
    return res.status(400).json({
      error: 'Categoria da refeição inválida.',
    });
  }

  if (
    typeof eatTime !== 'string' ||
    !eatTime.trim() ||
    Number.isNaN(new Date(eatTime).getTime())
  ) {
    return res.status(400).json({
      error: 'Data e horário da refeição inválidos.',
    });
  }

  if (
    description !== undefined &&
    typeof description !== 'string'
  ) {
    return res.status(400).json({
      error: 'Descrição inválida.',
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      error: 'Adicione pelo menos um alimento à refeição.',
    });
  }

  const validItems = items.every(
    (item: { foodId?: unknown; grams?: unknown }) =>
      Number.isInteger(item.foodId) &&
      Number(item.foodId) > 0 &&
      typeof item.grams === 'number' &&
      Number.isFinite(item.grams) &&
      item.grams > 0,
  );

  if (!validItems) {
    return res.status(400).json({
      error: 'Alimentos ou quantidades inválidos.',
    });
  }

  const parsedEatTime = new Date(eatTime);

  try {
    const meal = await prisma.$transaction(
      async (tx) => {
        const foods = await tx.food.findMany({
          where: {
            id: {
              in: items.map(
                (item: { foodId: number }) => item.foodId,
              ),
            },
            userId,
          },
        });

        if (foods.length !== items.length) {
          throw new Error('FOOD_NOT_FOUND');
        }

        const meal = await tx.meal.create({
          data: {
            type,
            eatTime: parsedEatTime,
            description,
            userId,
          },
        });

        await tx.mealFood.createMany({
          data: items.map(
            (item: { foodId: number; grams: number }) => {
              const food = foods.find(
                (f) => f.id === item.foodId,
              )!;

              return {
                mealId: meal.id,
                foodId: food.id,
                foodG: item.grams,
                calories:
                  (food.caloriesPer100g * item.grams) / 100,
                carbs:
                  (food.carbsPer100g * item.grams) / 100,
                protein:
                  (food.proteinPer100g * item.grams) / 100,
                fat:
                  (food.fatPer100g * item.grams) / 100,
              };
            },
          ),
        });

        return meal;
      },
    );

    return res.status(201).json(meal);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === 'FOOD_NOT_FOUND'
    ) {
      return res.status(400).json({
        error: 'Um ou mais alimentos não foram encontrados.',
      });
    }

    console.error('Erro ao criar refeição:', error);

    return res.status(500).json({
      error: 'Não foi possível cadastrar a refeição.',
    });
  }
}

// Edita uma refeição
export async function updateMeal(
  req: Request,
  res: Response,
) {
  const id = Number(req.params.id);
  const userId = req.userId;

  if (!userId) {
    return res.status(401).json({
      error: 'Usuário não autenticado.',
    });
  }

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      error: 'ID da refeição inválido.',
    });
  }

  const {
    type,
    eatTime,
    description,
    items,
  } = req.body;

  const validTypes = [
    'breakfast',
    'lunch',
    'snack',
    'dinner',
  ];

  if (!validTypes.includes(type)) {
    return res.status(400).json({
      error: 'Categoria da refeição inválida.',
    });
  }

  if (
    typeof eatTime !== 'string' ||
    !eatTime.trim() ||
    Number.isNaN(new Date(eatTime).getTime())
  ) {
    return res.status(400).json({
      error: 'Data e horário da refeição inválidos.',
    });
  }

  if (
    description !== undefined &&
    description !== null &&
    typeof description !== 'string'
  ) {
    return res.status(400).json({
      error: 'Descrição inválida.',
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      error: 'Adicione pelo menos um alimento à refeição.',
    });
  }

  const validItems = items.every((item: unknown) => {
    if (!item || typeof item !== 'object') {
      return false;
    }

    const mealItem = item as {
      foodId?: unknown;
      grams?: unknown;
    };

    return (
      Number.isInteger(mealItem.foodId) &&
      Number(mealItem.foodId) > 0 &&
      typeof mealItem.grams === 'number' &&
      Number.isFinite(mealItem.grams) &&
      mealItem.grams > 0
    );
  });

  if (!validItems) {
    return res.status(400).json({
      error: 'Alimentos ou quantidades inválidos.',
    });
  }

  // Consolida alimentos repetidos para respeitar
  // a chave composta (mealId, foodId).
  const normalizedItems = new Map<number, number>();

  for (const item of items as {
    foodId: number;
    grams: number;
  }[]) {
    const currentGrams = normalizedItems.get(item.foodId) ?? 0;
    normalizedItems.set(item.foodId, currentGrams + item.grams);
  }

  const parsedEatTime = new Date(eatTime);

  try {
    const updatedMeal = await prisma.$transaction(
      async (tx) => {
        const existingMeal = await tx.meal.findFirst({
          where: {
            id,
            userId,
          },
        });

        if (!existingMeal) {
          return null;
        }

        const foodIds = Array.from(normalizedItems.keys());

        const foods = await tx.food.findMany({
          where: {
            id: {
              in: foodIds,
            },
            userId,
          },
        });

        if (foods.length !== foodIds.length) {
          throw new Error('FOOD_NOT_FOUND');
        }

        await tx.meal.update({
          where: { id },
          data: {
            type,
            eatTime: parsedEatTime,
            description:
              typeof description === 'string'
                ? description
                : null,
          },
        });

        await tx.mealFood.deleteMany({
          where: {
            mealId: id,
          },
        });

        const foodById = new Map(
          foods.map((food) => [food.id, food]),
        );

        await tx.mealFood.createMany({
          data: Array.from(normalizedItems.entries()).map(
            ([foodId, grams]) => {
              const food = foodById.get(foodId)!;

              return {
                mealId: id,
                foodId,
                foodG: grams,
                calories:
                  (food.caloriesPer100g * grams) / 100,
                carbs:
                  (food.carbsPer100g * grams) / 100,
                protein:
                  (food.proteinPer100g * grams) / 100,
                fat:
                  (food.fatPer100g * grams) / 100,
              };
            },
          ),
        });

        return tx.meal.findUnique({
          where: { id },
          include: {
            foods: {
              include: {
                food: true,
              },
            },
          },
        });
      },
    );

    if (!updatedMeal) {
      return res.status(404).json({
        error: 'Refeição não encontrada.',
      });
    }

    return res.json(updatedMeal);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === 'FOOD_NOT_FOUND'
    ) {
      return res.status(400).json({
        error: 'Um ou mais alimentos não foram encontrados.',
      });
    }

    console.error('Erro ao editar refeição:', error);

    return res.status(500).json({
      error: 'Não foi possível editar a refeição.',
    });
  }
}

// Exclui uma refeição
export async function deleteMeal(
  req: Request,
  res: Response,
) {
  const id = Number(req.params.id);
  const userId = req.userId;

  if (!userId) {
    return res.status(401).json({
      error: 'Usuário não autenticado.',
    });
  }

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      error: 'ID da refeição inválido.',
    });
  }

  const deleted = await prisma.$transaction(
    async (tx) => {
      const meal = await tx.meal.findFirst({
        where: {
          id,
          userId,
        },
        select: {
          id: true,
        },
      });

      if (!meal) {
        return false;
      }

      await tx.mealFood.deleteMany({
        where: {
          mealId: id,
        },
      });

      await tx.meal.delete({
        where: {
          id,
        },
      });

      return true;
    },
  );

  if (!deleted) {
    return res.status(404).json({
      error: 'Refeição não encontrada.',
    });
  }

  return res.status(204).send();
}
