"""Read-only presentation labels for exact public question versions."""

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
import re
from types import MappingProxyType
from typing import Mapping


RECORD_FIELDS = {'id', 'version_id', 'level', 'evidence'}
EVIDENCE_FIELDS = {'role', 'reviewer', 'path', 'sha256', 'anchor_ids'}
SHA256 = re.compile(r'[0-9a-fA-F]{64}')


def _json_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError('duplicate JSON key')
    return result


def _invalid_constant(value):
    raise ValueError(f'invalid JSON constant: {value}')


def _text(value):
    return isinstance(value, str) and bool(value.strip())


def _valid_evidence(evidence):
    return (
        isinstance(evidence, dict) and set(evidence) == EVIDENCE_FIELDS
        and all(_text(evidence[key]) for key in ('role', 'reviewer', 'path', 'sha256'))
        and SHA256.fullmatch(evidence['sha256']) is not None
        and isinstance(evidence['anchor_ids'], list)
        and all(_text(anchor) for anchor in evidence['anchor_ids'])
    )


def _levels_from(data):
    envelope = json.loads(data.decode('utf-8-sig'), object_pairs_hook=_json_object, parse_constant=_invalid_constant)
    if not isinstance(envelope, dict) or not isinstance(envelope.get('records'), list):
        raise ValueError('difficulty overlay must have a records array')

    levels = {}
    for record in envelope['records']:
        if not isinstance(record, dict) or set(record) != RECORD_FIELDS:
            raise ValueError('invalid difficulty record fields')
        qid, version = record['id'], record['version_id']
        level, evidence = record['level'], record['evidence']
        if (not _text(qid) or qid != qid.strip() or not _text(version) or version != version.strip()
                or type(level) is not int or not 1 <= level <= 5):
            raise ValueError('invalid difficulty record identity or level')
        if not isinstance(evidence, list) or not evidence or not all(_valid_evidence(row) for row in evidence):
            raise ValueError('invalid difficulty evidence')
        key = (qid, version)
        if key in levels:
            raise ValueError('duplicate question version')
        levels[key] = level
    return levels


@dataclass(frozen=True, slots=True)
class DifficultyLabels:
    _levels: Mapping[tuple[str, str], int]
    status: str
    sha256: str | None = None

    @classmethod
    def from_path(cls, path: Path):
        """Load one snapshot. Missing and invalid files leave all labels unapplied."""
        try:
            data = path.read_bytes()
            levels = _levels_from(data)
        except FileNotFoundError:
            return cls(MappingProxyType({}), 'missing')
        except (OSError, ValueError, RecursionError):
            return cls(MappingProxyType({}), 'invalid')
        return cls(MappingProxyType(levels), 'loaded', hashlib.sha256(data).hexdigest())

    @property
    def count(self):
        return len(self._levels)

    def level_for(self, question):
        """Look up a level without changing the canonical public question passed by the caller."""
        if 'difficulty' not in question or question['difficulty'] is not None:
            return None
        qid, version = question.get('id'), question.get('version_id')
        if not isinstance(qid, str) or not isinstance(version, str):
            return None
        return self._levels.get((qid, version))
