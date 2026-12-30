# Runs on Intel and on Apple chips, without a graphics card. The models are not inside, see models.py.
FROM python:3.11-slim
RUN pip install --no-cache-dir torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir transformers==4.45.2 huggingface-hub==0.36.0 safetensors==0.5.3 numpy==1.24.3 \
  scipy==1.13.1 mir_eval==0.8.2 pretty_midi==0.2.10 mido==1.3.3 setuptools==78.1.1
# Most of what it asks for is only for training, and one part would need a compiler.
RUN pip install --no-cache-dir --no-deps transkun==2.0.1
# socat is for the door in compose.yaml.
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 socat && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY heard.py engine.py serve.py ./
USER 10001:10001
# Transformers copies the code of the model to a folder before it runs it.
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HOME=/tmp/huggingface HF_HUB_OFFLINE=1
# The models ask for the same big pieces of memory again and again. Keeping them saves a third of the time.
ENV MALLOC_MMAP_MAX_=0 MALLOC_TRIM_THRESHOLD_=4000000000 MALLOC_TOP_PAD_=268435456
CMD ["python", "serve.py"]
