"""Translate learning catalog text with an offline M2M100 CTranslate2 model."""
import argparse
import copy
import html
from html.parser import HTMLParser
from functools import lru_cache
import json
import os
import re
import sys

LANGUAGES = ('en', 'si', 'ta')


class MarkupTranslator(HTMLParser):
    def __init__(self, translate):
        super().__init__(convert_charrefs=True)
        self.translate = translate
        self.parts = []

    def handle_starttag(self, tag, attrs):
        self.parts.append(self.get_starttag_text())

    def handle_startendtag(self, tag, attrs):
        self.parts.append(self.get_starttag_text())

    def handle_endtag(self, tag):
        self.parts.append(f'</{tag}>')

    def handle_data(self, data):
        self.parts.append(html.escape(self.translate(data), quote=False))


def translate_entry(source, target, translate):
    result = copy.deepcopy(source)
    result['medium'] = target
    result['published'] = False
    result['title'] = translate(source['title'])
    if 'body' in result and result['body']:
        if result.get('format') == 'html':
            parser = MarkupTranslator(translate)
            parser.feed(result['body'])
            parser.close()
            result['body'] = ''.join(parser.parts)
        else:
            result['body'] = translate(result['body'])
    for card in result.get('cards', []):
        for field in ('title', 'explanation'):
            card[field] = translate(card[field])
    if result.get('dashboard'):
        dashboard = result['dashboard']
        groups = {group: translate(group) for group in dashboard['groups']}
        dashboard['groups'] = [groups[group] for group in dashboard['groups']]
        for signal in dashboard['signals']:
            signal['group'] = groups[signal['group']]
            for field in ('title', 'meaning'):
                signal[field] = translate(signal[field])
    for question in result.get('questions', []):
        for field in ('question', 'explanation'):
            question[field] = translate(question[field])
        question['options'] = [translate(option) for option in question['options']]
    return result


class Model:
    def __init__(self, path):
        import ctranslate2
        import sentencepiece
        self.translator = ctranslate2.Translator(path, device='cpu', compute_type='int8', intra_threads=2, inter_threads=1)
        self.tokenizer = sentencepiece.SentencePieceProcessor(model_file=f'{path}/sentencepiece.bpe.model')

    @lru_cache(maxsize=4096)
    def translate(self, text, source, target):
        if not text.strip() or not any(character.isalpha() for character in text):
            return text
        # Preserve line breaks and surrounding whitespace. Split long text at word boundaries.
        parts = re.split(r'(\n+)', text)
        for index in range(0, len(parts), 2):
            part = parts[index]
            if not part.strip():
                continue
            leading = part[:len(part) - len(part.lstrip())]
            trailing = part[len(part.rstrip()):]
            tokens = self.tokenizer.encode(part.strip(), out_type=str)
            chunks = []
            while tokens:
                end = min(180, len(tokens))
                if len(tokens) > end:
                    boundary = next((position for position in range(end, max(0, end - 35), -1)
                                     if tokens[position].startswith('▁')), end)
                    end = boundary
                chunks.append(tokens[:end])
                tokens = tokens[end:]
            inputs = [[f'__{source}__', *chunk, '</s>'] for chunk in chunks]
            outputs = self.translator.translate_batch(inputs, target_prefix=[[f'__{target}__']] * len(inputs),
                                                      beam_size=2, max_decoding_length=512, max_batch_size=4)
            translated = []
            for output in outputs:
                hypothesis = output.hypotheses[0]
                if hypothesis and hypothesis[0] == f'__{target}__':
                    hypothesis = hypothesis[1:]
                if len(hypothesis) >= 511:
                    raise ValueError('Translation exceeded output limit')
                translated.append(self.tokenizer.decode(hypothesis))
            parts[index] = leading + ' '.join(translated) + trailing
        return ''.join(parts)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', required=True)
    args = parser.parse_args()
    request = json.load(sys.stdin)
    source = request['entry']
    targets = request['targets']
    if source['medium'] not in LANGUAGES or any(target not in LANGUAGES or target == source['medium'] for target in targets):
        raise ValueError('Unsupported languages')
    os.nice(10)
    model = Model(args.model)
    results = [translate_entry(source, target, lambda text: model.translate(text, source['medium'], target)) for target in targets]
    json.dump(results, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main()
