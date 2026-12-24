"""
PythonAnywhere Free WSGI configuration template for ANVAYA.
"""
import os
import sys
from pathlib import Path

PROJECT_HOME = Path("/home/YOUR_USERNAME/anvaya/backend")
if str(PROJECT_HOME) not in sys.path:
    sys.path.insert(0, str(PROJECT_HOME))

from dotenv import load_dotenv

load_dotenv()
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "anvaya.config")
os.environ.setdefault("ANVAYA_HOSTING_ENV", "pythonanywhere_free")

from django.core.wsgi import get_wsgi_application

application = get_wsgi_application()
