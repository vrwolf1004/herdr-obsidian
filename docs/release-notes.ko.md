# 릴리스 노트

[English](release-notes.md)

## 0.7.0

- herdr-app 모드(`mods/herdr-obsidian/`): `Ctrl+S` 저장, 제목의 변경 표시, 저장 충돌 시 다시 읽기·덮어쓰기 선택.
- 모드 아이콘 버튼에 호버 효과와 툴팁 추가.
- Obsidian 볼트 목록 경로를 고정값이 아니라 실행할 때 `%APPDATA%\obsidian\obsidian.json`에서 읽습니다.

## 0.6.0

- herdr-app 모드 추가 (처음에는 `herdr-app/` 폴더, 이후 `mods/herdr-obsidian/`으로 이동).
- 볼트 목록에서 `Delete`로 볼트 빼기 (`y`로 확인), 볼트 폴더 추가(`Ctrl+E`), Markdown 미리보기(`Ctrl+P`).

## 0.5.0

- 볼트 목록(오른쪽 위): 볼트는 `config.toml`에서 읽습니다. `↑`/`↓`로 고르고 `Enter`로 전환합니다.
- 폴더 열기(`Ctrl+O`): 상대 경로는 볼트 안, 절대 경로는 볼트 밖도 가능합니다.
- 파일 작업: 노트 생성(`Ctrl+N`), 폴더 생성(`Ctrl+G`), 이름 변경(`Ctrl+T`), `.trash/` 이동(`Ctrl+D`).
- 단축키 팝업(`Ctrl+H`)과 상태줄 오른쪽의 `Ctrl+H` 힌트.
- 안전한 저장: 임시 파일 후 이름 바꾸기, 실패 시 3초마다 재시도, `Ctrl+Q` 두 번이면 저장 없이 종료.
- 외부 변경 감지: 디스크 파일이 바뀌면 자동 저장을 멈추고, `Ctrl+S`로 덮어씁니다.
- `←`로 펼쳐진 폴더를 접거나, 상위 폴더로 이동합니다.
- 7개 언어 화면(en, ko, ru, fr, es, de, ja). ru, fr, es, de, ja는 검수 전 초안입니다.
