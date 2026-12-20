import unittest
from translate import translate_entry


class EntryTranslationTest(unittest.TestCase):
    def test_html_and_media(self):
        original = {'kind': 'theory', 'medium': 'en', 'published': True, 'title': 'Title',
                    'body': '<p>Stop <strong>here</strong> &amp; wait.</p>', 'format': 'html',
                    'category': 12, 'mediaId': 'image-id', 'youtubeUrl': 'https://www.youtube.com/watch?v=12345678901'}
        draft = translate_entry(original, 'si', lambda value: f'[{value}]')
        self.assertEqual(draft['body'], '<p>[Stop ]<strong>[here]</strong>[ &amp; wait.]</p>')
        self.assertEqual(draft['mediaId'], original['mediaId'])
        self.assertEqual(draft['youtubeUrl'], original['youtubeUrl'])
        self.assertEqual(draft['category'], 12)
        self.assertFalse(draft['published'])
        self.assertTrue(original['published'])

    def test_exam_answers_and_dashboard_groups(self):
        question = {'question': 'What?', 'options': ['A', 'B', 'C', 'D'], 'correct': 2,
                    'explanation': 'C', 'mediaId': 'abc', 'sign': 'stop.webp', 'videoId': 'video'}
        exam = {'kind': 'exam', 'medium': 'ta', 'title': 'Exam', 'published': True, 'questions': [question]}
        draft = translate_entry(exam, 'en', str.lower)
        self.assertEqual(draft['questions'][0]['options'], ['a', 'b', 'c', 'd'])
        self.assertEqual(draft['questions'][0]['correct'], 2)
        self.assertEqual(draft['questions'][0]['sign'], 'stop.webp')
        self.assertEqual(draft['questions'][0]['videoId'], 'video')
        dashboard = {'kind': 'practical', 'medium': 'en', 'title': 'Dashboard', 'published': True, 'classes': ['B'],
                     'dashboard': {'groups': ['Warnings'], 'signals': [{'group': 'Warnings', 'title': 'Oil', 'meaning': 'Stop', 'image': 'oil'}]}}
        translated = translate_entry(dashboard, 'ta', str.lower)
        self.assertEqual(translated['dashboard']['groups'], ['warnings'])
        self.assertEqual(translated['dashboard']['signals'][0]['group'], 'warnings')
        self.assertEqual(translated['classes'], ['B'])
        self.assertEqual(translated['dashboard']['signals'][0]['image'], 'oil')


if __name__ == '__main__':
    unittest.main()
