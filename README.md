# ITSM 가이드

IT 서비스 관리(ITSM)의 개념과 주요 활동을 한국어로 소개하는 CI/CD 실습 프로젝트입니다. 장애 대응 예시에서 사내 메일 장애를 접수하고 복구하는 네 단계를 살펴볼 수 있습니다.

## 로컬에서 실행하기

브라우저에서 [src/index.html](src/index.html)을 열면 페이지를 볼 수 있습니다. 테스트는 Node.js 24 이상에서 실행할 수 있으며, 별도로 설치할 npm 패키지는 없습니다.

```bash
npm test
```

테스트는 JavaScript 문법, 페이지 내부 링크, 정적 파일 경로, 장애 대응 탭과 패널의 연결을 확인합니다.

## GitHub Actions 실습

`main`에 push하거나 `main`을 대상으로 Pull Request를 열거나 갱신하면 [ITSM Guide Tests](.github/workflows/ci.yml) 워크플로가 `npm test`를 실행합니다.

1. 실습 브랜치에서 `src/index.html`을 수정한 뒤 `main`을 대상으로 Pull Request를 열고 **Checks** 탭에서 테스트 결과를 확인합니다.
2. 실패 흐름을 실습하려면 `id="practices"`를 `id="practices-check"`로 바꿔 push합니다. 링크 검사 실패를 확인한 뒤 ID를 되돌리면 검사가 다시 통과합니다.

## 프로젝트 구조

| 경로 | 역할 |
| --- | --- |
| `src/` | 소개 페이지, 스타일, 장애 대응 예시, 이미지 |
| `test/site.test.mjs` | 페이지 기본 검사 |
| `.github/workflows/ci.yml` | GitHub Actions 테스트 실행 |
