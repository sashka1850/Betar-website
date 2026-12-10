FROM python:3.12-slim
WORKDIR /app
COPY server/catalog_admin/requirements.txt /tmp/catalog-requirements.txt
RUN pip install --no-cache-dir -r /tmp/catalog-requirements.txt && mkdir /data && chown 10001:10001 /data
COPY server/catalog_admin /app/server/catalog_admin
COPY dist /app/dist
USER 10001:10001
ENV CATALOG_DATA_DIR=/data PYTHONDONTWRITEBYTECODE=1
EXPOSE 8000
CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT:-8000} --workers 2 'server.catalog_admin.app:create_app()'"]
