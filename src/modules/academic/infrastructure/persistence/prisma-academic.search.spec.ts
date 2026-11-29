import { searchPattern } from './prisma-academic.search.js';

describe('searchPattern', () => {
  it('quita tildes, pasa a minúsculas y compacta espacios', () => {
    expect(searchPattern('  Programación   II ')).toBe('%programacion ii%');
    expect(searchPattern('Señal')).toBe('%senal%');
  });

  it('escapa los comodines de LIKE', () => {
    expect(searchPattern(String.raw`100%_a\b`)).toBe(String.raw`%100\%\_a\\b%`);
  });
});
