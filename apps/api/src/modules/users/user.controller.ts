import { UpdateMeSchema } from '@wearcircle/shared';
import type { RequestHandler } from 'express';
import { currentUser } from '../../middleware/require-user.ts';
import { validated } from '../../middleware/validate.ts';
import * as userService from './user.service.ts';

export const patchMeSchemas = { body: UpdateMeSchema };

export const getMe: RequestHandler = async (req, res) => {
  res.json(await userService.getMe(currentUser(req).id));
};

export const patchMe: RequestHandler = async (req, res) => {
  const { body } = validated(req, patchMeSchemas);
  res.json(await userService.updateMe(currentUser(req).id, body));
};
