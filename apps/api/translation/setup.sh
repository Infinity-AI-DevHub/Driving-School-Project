#!/usr/bin/env bash
# One-time Ubuntu setup for the offline learning translator.
set -euo pipefail
umask 022
base=/opt/ruwansiri-translation
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
model_revision=55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636

apt-get update
apt-get install -y python3-venv
mkdir -p "$base"
python3 -m venv "$base/venv"
python="$base/venv/bin/python"

if [[ ! -f "$base/model/model.bin" || ! -f "$base/model/sentencepiece.bpe.model" ]]; then
  "$python" -m pip install 'torch==2.7.1' --index-url https://download.pytorch.org/whl/cpu
  "$python" -m pip install 'ctranslate2==4.9.4' 'transformers==4.57.6' 'sentencepiece==0.2.3'
  model_staging=$(mktemp -d "$base/model-staging.XXXXXX")
  trap 'rm -rf -- "$model_staging"' EXIT
  # Preserve the original checkpoint, and explicitly register all 100 language
  # tokens before conversion. The old checkpoint's tokenizer configuration does
  # not list them as additional special tokens in recent Transformers versions.
  HF_HOME="$base/download-cache" "$python" - "$model_revision" "$model_staging" <<'PYTHON'
import pathlib
import shutil
import sys
from huggingface_hub import snapshot_download
from transformers import M2M100Tokenizer
from ctranslate2.converters import TransformersConverter

revision, staging = sys.argv[1:]
files = ['config.json', 'pytorch_model.bin', 'vocab.json', 'sentencepiece.bpe.model', 'tokenizer_config.json', 'README.md']
snapshot = pathlib.Path(snapshot_download('facebook/m2m100_418M', revision=revision, allow_patterns=files))
source = pathlib.Path(staging) / 'source'
source.mkdir()
for name in files:
    if (snapshot / name).is_file():
        (source / name).symlink_to(snapshot / name)
tokenizer = M2M100Tokenizer.from_pretrained(str(source))
tokenizer.add_special_tokens({'additional_special_tokens': list(tokenizer.lang_code_to_token.values())})
# Save tokenizer metadata in a separate directory to avoid writing into the cached model.
tokenizer_dir = pathlib.Path(staging) / 'tokenizer'
tokenizer.save_pretrained(str(tokenizer_dir))
for file in tokenizer_dir.iterdir():
    destination = source / file.name
    if destination.is_symlink():
        destination.unlink()
    shutil.copyfile(file, destination)
converted = pathlib.Path(staging) / 'converted'
TransformersConverter(str(source), copy_files=['sentencepiece.bpe.model']).convert(str(converted), quantization='int8')
if (snapshot / 'README.md').exists():
    shutil.copyfile(snapshot / 'README.md', converted / 'SOURCE.md')
PYTHON
  test -s "$model_staging/converted/model.bin"
  test -s "$model_staging/converted/sentencepiece.bpe.model"
  if [[ -e "$base/model" ]]; then
    echo 'An incomplete model directory exists. Move it aside before retrying.' >&2
    exit 1
  fi
  mv "$model_staging/converted" "$base/model"
else
  "$python" -m pip install 'ctranslate2==4.9.4' 'sentencepiece==0.2.3'
fi

# Verify local inference before enabling the API. No learner information is used.
printf '%s\n' '{"entry":{"kind":"category","medium":"en","title":"Stop at the red traffic light.","published":false},"targets":["si","ta"]}' |
  "$python" "$script_dir/translate.py" --model "$base/model" |
  "$python" -c 'import json,sys; items=json.load(sys.stdin); assert len(items)==2; assert items[0]["medium"]=="si" and any("\u0d80" <= c <= "\u0dff" for c in items[0]["title"]); assert items[1]["medium"]=="ta" and any("\u0b80" <= c <= "\u0bff" for c in items[1]["title"]); print(json.dumps(items,ensure_ascii=False,indent=2))'
printf '\n%s\n' 'Offline translation model is ready. Add the two LEARNING_TRANSLATION_* paths to the API environment.'
