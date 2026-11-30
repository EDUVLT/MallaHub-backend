import { describe, expect, it } from 'vitest';
import { OwnResourceVoteError } from '../errors/resource.errors.js';
import { assertCanVote, toggleVote } from './vote.js';

describe('voto de recurso', () => {
  it('crea un voto nuevo', () => expect(toggleVote(null, 'up')).toBe('up'));
  it('retira un voto repetido', () =>
    expect(toggleVote('up', 'up')).toBeNull());
  it('cambia el valor', () => expect(toggleVote('up', 'down')).toBe('down'));
  it('prohíbe votar el recurso propio', () =>
    expect(() => assertCanVote('autor', 'autor')).toThrow(
      OwnResourceVoteError,
    ));
});
