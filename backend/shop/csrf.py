"""What people see when Django refuses a form because of its CSRF protection.

In the admin this happens innocently: a login form sent twice (Enter + click) — the first one signs in and replaces
the security token, so the second is refused — or a form left open in a tab for too long. Nothing is saved from the
refused request either way; instead of a bare "403 CSRF verification failed" page, people are sent where they were
going: signed-in staff to the admin (or the page they were heading to), everyone else back to a fresh form.
"""
from django.conf import settings
from django.shortcuts import redirect
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.csrf import csrf_failure as django_csrf_failure


def csrf_failure(request, reason=''):
    admin = '/' + settings.ADMIN_URL
    if not request.path.startswith(admin):
        return django_csrf_failure(request, reason)
    user = getattr(request, 'user', None)
    if user is not None and user.is_authenticated and user.is_staff:
        target = request.GET.get('next', '')
        safe = target.startswith(admin) and url_has_allowed_host_and_scheme(
            target, allowed_hosts={request.get_host()}, require_https=request.is_secure())
        if request.path.startswith(admin + 'login/'):
            return redirect(target if safe else admin)
        return redirect(request.get_full_path())  # an expired form elsewhere in the admin: open it again
    return redirect(request.get_full_path())      # not signed in: the login form again, with a fresh token
