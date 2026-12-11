@domain @RF-8 @RF-9 @RF-15
Feature: Roulette reel
  As the roulette
  I want a reel of names that always ends on the drawn secret friend
  So that the spin is only visual, never shows my own name and builds suspense with near misses

  Scenario Outline: The reel ends on the real result
    Given Ana sees the roulette with the other participants "<others>" and the result is "<result>"
    When the reel is generated with the seed <seed>
    Then the reel ends on "<result>"
    And the reel does not contain "Ana"
    And the reel never repeats a name in a row
    And "<result>" appears shortly before the end

    Examples:
      | others                  | result | seed |
      | Luis, Marta             | Marta  | 1    |
      | Luis, Marta, Pedro, Sol | Pedro  | 7    |
      | Luis, Marta, Pedro, Sol | Luis   | 99   |
