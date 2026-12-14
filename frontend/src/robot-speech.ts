import {Component, input} from '@angular/core';

@Component({
  selector: 'robot-speech',
  template: `
    <span class="robot-speech">
      <span class="robot-face" aria-hidden="true"><i></i></span>
      <strong class="speech-bubble" [class.wrong-answer]="!correct()">{{answer()}}</strong>
    </span>
    <small class="answer-status" [class.good]="correct()" [class.bad]="!correct()">
      <span aria-hidden="true">{{correct()?'✓':'×'}}</span> {{correct()?'Correct':'Incorrect'}}
    </small>
  `,
})
export class RobotSpeech {
  answer = input.required<string>();
  correct = input.required<boolean>();
}
