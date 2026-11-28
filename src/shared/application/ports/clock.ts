/** Fuente de la hora actual. Permite fijar el tiempo en los tests. */
export abstract class Clock {
  abstract now(): Date;
}
