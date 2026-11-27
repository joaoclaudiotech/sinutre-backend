
import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { prisma } from '../prisma';

export const foodRouter = Router();

type FoodData = {
  name: string;
  caloriesPer100g: number;
  carbsPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
};

type FoodValidation =
  | { data: FoodData }
  | { error: string };

function validateFood(data: any): FoodValidation {
  const name = typeof data.name === 'string' ? data.name.trim() : '';

  const fields = [
    'caloriesPer100g',
    'carbsPer100g',
    'proteinPer100g',
    'fatPer100g',
  ] as const;

  const values: Omit<FoodData, 'name'> = {
    caloriesPer100g: 0,
    carbsPer100g: 0,
    proteinPer100g: 0,
    fatPer100g: 0,
  };

  for (const field of fields) {
    const value = Number(data[field]);

    if (
      data[field] === '' ||
      data[field] === null ||
      data[field] === undefined ||
      !Number.isFinite(value) ||
      value < 0
    ) {
      return {
        error: `O campo ${field} deve ser um número válido e não negativo.`,
      };
    }

    values[field] = value;
  }

  if (!name) {
    return { error: 'O nome do alimento é obrigatório.' };
  }

  if (name.length > 100) {
    return {
      error: 'O nome do alimento deve ter no máximo 100 caracteres.',
    };
  }

  return {
    data: {
      name,
      ...values,
    },
  };
}

// Lista os alimentos do usuário autenticado
foodRouter.get('/', requireAuth, async (req, res) => {
  const search = String(req.query.search ?? '');

  const foods = await prisma.food.findMany({
    where: {
      userId: req.userId!,
      name: {
        contains: search,
      },
    },
    take: 10,
    orderBy: {
      name: 'asc',
    },
  });

  return res.json(foods);
});

// Cadastra um alimento
foodRouter.post('/', requireAuth, async (req, res) => {
  const validation = validateFood(req.body);

  if ('error' in validation) {
    return res.status(400).json({ error: validation.error });
  }

  const food = await prisma.food.create({
    data: {
      ...validation.data,
      userId: req.userId!,
    },
  });

  return res.status(201).json(food);
});

// Edita um alimento
foodRouter.put('/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID do alimento inválido.' });
  }

  const validation = validateFood(req.body);

  if ('error' in validation) {
    return res.status(400).json({ error: validation.error });
  }

  const existingFood = await prisma.food.findFirst({
    where: {
      id,
      userId: req.userId!,
    },
  });

  if (!existingFood) {
    return res.status(404).json({ error: 'Alimento não encontrado.' });
  }

  const updatedFood = await prisma.food.update({
    where: { id },
    data: validation.data,
  });

  return res.json(updatedFood);
});

// Exclui um alimento
foodRouter.delete('/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID do alimento inválido.' });
  }

  const food = await prisma.food.findFirst({
    where: {
      id,
      userId: req.userId!,
    },
    include: {
      _count: {
        select: {
          meals: true,
        },
      },
    },
  });

  if (!food) {
    return res.status(404).json({ error: 'Alimento não encontrado.' });
  }

  if (food._count.meals > 0) {
    return res.status(409).json({
      error:
        'Não é possível excluir este alimento porque ele está associado a uma ou mais refeições.',
    });
  }

  await prisma.food.delete({
    where: { id },
  });

  return res.status(204).send();
});
