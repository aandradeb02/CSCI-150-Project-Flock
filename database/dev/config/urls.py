"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path, re_path
from parking.views import parking_lots, upload_lot_image
from accounts.views import signup_view, login_view

urlpatterns = [
    path('admin/', admin.site.urls),
    re_path(r'^api/lots/?$', parking_lots, name='parking_lots_api'),
    path('api/lots/', parking_lots),
    path('api/lots', parking_lots),
    path('api/lots/upload/', upload_lot_image, name='upload_lot_image'),

    # New endpoints for account management
    path('api/accounts/signup/', signup_view, name='signup'),
    path('api/accounts/login/', login_view, name='login'),

    # New endpoint for the React frontend
    path('', parking_lots, name='parking_lots'),
]
