"""Current avatar IDs; retired IDs resolve to the new official mascot without changing user identities."""
import re
DEFAULT='pw0f0'
PATTERN=re.compile(r'pw([0-9]|[1-5][0-9])f([0-7])')
VALUES=tuple(f'pw{i}f{j}' for i in range(60) for j in range(8))
def normalize(value):
    return value if isinstance(value,str) and PATTERN.fullmatch(value) else DEFAULT
