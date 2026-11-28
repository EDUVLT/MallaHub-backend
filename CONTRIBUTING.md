# Cómo contribuir a MallaHub

¡Gracias por tu interés! MallaHub es un proyecto de EDUVLT y lo construye la comunidad.

## Antes de empezar

- Para cambios grandes, abre primero un *issue* para conversar el enfoque.
- Sigue las convenciones del repositorio y pasa los chequeos (`pnpm lint`, `pnpm typecheck`, `pnpm test`).
- Un *pull request* por cambio, con una descripción clara de qué cambia y por qué.

## Licencia de tus aportes

El código de MallaHub se distribuye bajo **GNU AGPL v3.0 o posterior** (`AGPL-3.0-or-later`). Al contribuir, aceptas que tu aporte se publique bajo esa misma licencia.

La documentación técnica se publica bajo **CC BY 4.0**.

## Developer Certificate of Origin (DCO)

Usamos el [DCO 1.1](https://developercertificate.org/) para dejar constancia de que tienes derecho a aportar el código que envías. No es una cesión de derechos: conservas la autoría.

Cada commit debe llevar una línea `Signed-off-by` con tu nombre y correo:

```text
Signed-off-by: Nombre Apellido <correo@ejemplo.com>
```

Git la agrega automáticamente con la opción `-s`:

```bash
git commit -s -m "feat: agrega filtro por universidad"
```

Si olvidaste firmar, corrige el último commit con `git commit --amend -s --no-edit`, o varios con `git rebase --signoff main`.

Al firmar, certificas lo siguiente (texto del DCO 1.1):

> By making a contribution to this project, I certify that:
>
> (a) The contribution was created in whole or in part by me and I have the right to submit it under the open source license indicated in the file; or
>
> (b) The contribution is based upon previous work that, to the best of my knowledge, is covered under an appropriate open source license and I have the right under that license to submit that work with modifications, whether created in whole or in part by me, under the same open source license (unless I am permitted to submit under a different license), as indicated in the file; or
>
> (c) The contribution was provided directly to me by some other person who certified (a), (b) or (c) and I have not modified it.
>
> (d) I understand and agree that this project and the contribution are public and that a record of the contribution (including all personal information I submit with it, including my sign-off) is maintained indefinitely and may be redistributed consistent with this project or the open source license(s) involved.

## Contenido académico

Este repositorio contiene **software**. Los materiales educativos (apuntes, sílabos, exámenes) no se aportan aquí, sino a través de la plataforma. Cada recurso conserva su propia licencia y derechos de autor: subir un archivo no lo convierte en contenido libre.
