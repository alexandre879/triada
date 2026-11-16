# ---------------------------------------------------------------- 1. build the React storefront
FROM node:22-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

# ---------------------------------------------------------------- 2. Django app (API + admin + storefront)
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app

# exact, tested versions (requirements.lock is generated from requirements.txt)
COPY backend/requirements.lock backend/requirements.lock
RUN pip install -r backend/requirements.lock

COPY backend backend
COPY --from=web /app/dist dist

# static files + compiled translations are baked into the image; the storefront is pre-compressed
# (brotli + gzip) so WhiteNoise never compresses on the fly
RUN python -m whitenoise.compress dist \
    && cd backend \
    && DJANGO_SECRET_KEY=build-only DJANGO_DEBUG=0 python manage.py collectstatic --noinput \
    && DJANGO_SECRET_KEY=build-only DJANGO_DEBUG=0 python manage.py build_locale \
    && chmod +x start.sh \
    && useradd --create-home --uid 10001 triada \
    && mkdir -p media && chown -R triada:triada media

USER triada
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/api/health/' % os.environ.get('PORT','8000'), timeout=4)"
CMD ["/app/backend/start.sh"]
