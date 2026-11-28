/** Genera identificadores para entidades nuevas (puerto: la implementación vive en infraestructura). */
export abstract class IdGenerator {
  abstract next(): string;
}
