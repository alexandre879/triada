#!/bin/sh
# Container entrypoint: prepare the database, then serve with gunicorn.
set -e
cd /app/backend

python manage.py migrate --noinput
python manage.py createcachetable
python manage.py seed_catalog          # adds missing starter products only; never overwrites your edits

# first deploy: create the admin account from DJANGO_SUPERUSER_USERNAME / _PASSWORD / _EMAIL (skipped if it exists)
if [ -n "$DJANGO_SUPERUSER_USERNAME" ] && [ -n "$DJANGO_SUPERUSER_PASSWORD" ]; then
  python manage.py shell -c "
from django.contrib.auth import get_user_model
U = get_user_model()
import os
name = os.environ['DJANGO_SUPERUSER_USERNAME']
if not U.objects.filter(username=name).exists():
    U.objects.create_superuser(name, os.environ.get('DJANGO_SUPERUSER_EMAIL', ''), os.environ['DJANGO_SUPERUSER_PASSWORD'])
    print('created admin user', name)
"
fi

# threads: an AI-assistant reply streams for several seconds; threads keep the rest of the site responsive meanwhile
exec gunicorn config.wsgi \
  --bind "0.0.0.0:${PORT:-8000}" \
  --workers "${WEB_CONCURRENCY:-3}" \
  --worker-class gthread \
  --threads "${GUNICORN_THREADS:-8}" \
  --timeout 60 \
  --forwarded-allow-ips '*' \
  --access-logfile -
