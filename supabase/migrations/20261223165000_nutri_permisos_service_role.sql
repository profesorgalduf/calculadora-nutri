-- La función de la API usa el rol service_role, que en este proyecto no tiene permisos por defecto en tablas nuevas.
grant select, insert, update, delete on public.nutri_registro, public.nutri_claves_api to service_role;
