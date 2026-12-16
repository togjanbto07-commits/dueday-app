from fastapi import FastAPI,Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from fastapi.middleware.cors import CORSMiddleware
from .auth import router as auth
from .routers.subscriptions import router as subscriptions
from .routers.summary import router as summary
app=FastAPI(title='DueDay API')
app.add_middleware(CORSMiddleware,allow_origins=['http://localhost:5500','http://127.0.0.1:5500'],allow_methods=['*'],allow_headers=['*'])
for router in (auth,subscriptions,summary): app.include_router(router,prefix='/api')
@app.exception_handler(RequestValidationError)
async def validation(request:Request,exc:RequestValidationError):
    fields={'.'.join(map(str,e['loc'][1:])):e['msg'] for e in exc.errors()}
    return JSONResponse(status_code=400,content={'error':{'code':'VALIDATION_ERROR','message':'Invalid input','fields':fields}})
@app.exception_handler(HTTPException)
async def http_error(request:Request,exc:HTTPException):
    return JSONResponse(status_code=exc.status_code,content={'error':{'code':{400:'VALIDATION_ERROR',401:'UNAUTHORIZED',404:'NOT_FOUND',409:'EMAIL_TAKEN'}.get(exc.status_code,'HTTP_ERROR'),'message':str(exc.detail),'fields':{}}},headers=exc.headers)

# Serve the existing team frontend on the same origin as the API.
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi.responses import RedirectResponse
@app.get('/', include_in_schema=False)
def home():
    return RedirectResponse('/frontend/login.html')
app.mount('/frontend', StaticFiles(directory=Path(__file__).resolve().parents[2] / 'frontend'), name='frontend')
