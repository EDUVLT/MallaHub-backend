/** Objeto con identidad: dos entidades son la misma si comparten id, aunque cambien sus datos. */
export abstract class Entity<Props extends object> {
  protected constructor(
    readonly id: string,
    protected props: Props,
  ) {}

  equals(other: Entity<Props> | null | undefined): boolean {
    return other instanceof Entity && other.id === this.id;
  }
}
