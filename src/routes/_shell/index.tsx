import { createFileRoute } from "@tanstack/react-router";
import { HomeRedirect } from "@/components/HomeRedirect";

/**
 * `/` não tem tela própria: leva cada pessoa à guia inicial dela. É para onde
 * apontam o `admin`, o pós-convite, o pós-login e as telas de erro e 404.
 */
export const Route = createFileRoute("/_shell/")({
  component: HomeRedirect,
});
