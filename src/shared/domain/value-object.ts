/** Objeto definido solo por su valor: inmutable y comparable por contenido. */
export abstract class ValueObject<Value> {
  protected constructor(readonly value: Value) {
    Object.freeze(this);
  }

  equals(other: ValueObject<Value> | null | undefined): boolean {
    return (
      other instanceof ValueObject &&
      other.constructor === this.constructor &&
      JSON.stringify(other.value) === JSON.stringify(this.value)
    );
  }

  toString(): string {
    return String(this.value);
  }
}
