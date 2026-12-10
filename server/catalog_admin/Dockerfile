FROM python:3.12-slim
WORKDIR /app
COPY server/catalog_admin/requirements.txt /tmp/catalog-requirements.txt
RUN --mount=type=secret,id=pip_ca \
    if [ -f /run/secrets/pip_ca ]; then export PIP_CERT=/run/secrets/pip_ca; fi; \
    pip install --no-cache-dir -r /tmp/catalog-requirements.txt && mkdir /data && chown 10001:10001 /data
COPY server/catalog_admin /app/server/catalog_admin
COPY dist /app/dist
RUN chmod -R a+rX /app/server /app/dist
USER 10001:10001
ENV CATALOG_DATA_DIR=/data PYTHONDONTWRITEBYTECODE=1
EXPOSE 8000
CMD ["sh", "-c", "exec gunicorn --no-control-socket --bind 0.0.0.0:${PORT:-8000} --workers 2 'server.catalog_admin.app:create_app()'"]
