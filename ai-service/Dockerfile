FROM python:3.12-slim
WORKDIR /worker
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY generator.py worker.py ./
USER 65532:65532
CMD ["python","-u","worker.py"]
